import { BookingStatus, BorrowStatus, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

// An in-memory stand-in for PrismaService, used by the end-to-end suites so they
// need no database and no network. It implements only what the application calls,
// but with the behaviour that matters: filters, ordering, relations, unique
// constraints and foreign keys answer the way PostgreSQL would.

type Row = Record<string, any>;
type Args = Record<string, any>;

interface Relation {
  model: string;
  kind: 'one' | 'many';
  // one: this row's column holding the other row's id
  // many: the other model's column holding this row's id
  key: string;
}

interface ModelConfig {
  unique?: string[][];
  foreign?: { field: string; model: string }[];
  relations?: Record<string, Relation>;
  defaults?: () => Row;
}

const CONFIG: Record<string, ModelConfig> = {
  user: {
    unique: [['email']],
    defaults: () => ({ role: Role.PATRON }),
  },
  genre: {
    unique: [['name'], ['slug']],
    relations: { books: { model: 'book', kind: 'many', key: 'genreId' } },
  },
  book: {
    unique: [['isbn']],
    foreign: [{ field: 'genreId', model: 'genre' }],
    defaults: () => ({ coverImage: null }),
    relations: {
      genre: { model: 'genre', kind: 'one', key: 'genreId' },
      reviews: { model: 'review', kind: 'many', key: 'bookId' },
    },
  },
  review: {
    unique: [['bookId', 'userId']],
    foreign: [
      { field: 'bookId', model: 'book' },
      { field: 'userId', model: 'user' },
    ],
    defaults: () => ({ comment: null }),
    relations: {
      user: { model: 'user', kind: 'one', key: 'userId' },
      book: { model: 'book', kind: 'one', key: 'bookId' },
    },
  },
  space: {
    unique: [['name']],
    relations: { bookings: { model: 'booking', kind: 'many', key: 'spaceId' } },
  },
  booking: {
    foreign: [
      { field: 'spaceId', model: 'space' },
      { field: 'userId', model: 'user' },
    ],
    defaults: () => ({ status: BookingStatus.CONFIRMED }),
    relations: {
      space: { model: 'space', kind: 'one', key: 'spaceId' },
      user: { model: 'user', kind: 'one', key: 'userId' },
    },
  },
  borrowRequest: {
    foreign: [
      { field: 'bookId', model: 'book' },
      { field: 'userId', model: 'user' },
    ],
    defaults: () => ({
      status: BorrowStatus.REQUESTED,
      requestDate: new Date(),
      dueDate: null,
      returnDate: null,
      fineAmount: 0,
    }),
    relations: {
      book: { model: 'book', kind: 'one', key: 'bookId' },
      user: { model: 'user', kind: 'one', key: 'userId' },
    },
  },
};

const known = (code: string, message: string) =>
  new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion: 'fake',
  });

const isPlainObject = (value: unknown): value is Row =>
  typeof value === 'object' &&
  value !== null &&
  !(value instanceof Date) &&
  !Array.isArray(value);

const comparable = (value: unknown) =>
  value instanceof Date ? value.getTime() : value;

function matchesValue(actual: unknown, condition: unknown): boolean {
  if (!isPlainObject(condition)) {
    return comparable(actual) === comparable(condition);
  }
  const left = comparable(actual) as any;
  return Object.entries(condition).every(([operator, expected]) => {
    const right = comparable(expected) as any;
    switch (operator) {
      case 'equals':
        return left === right;
      case 'not':
        return left !== right;
      case 'gt':
        return left > right;
      case 'gte':
        return left >= right;
      case 'lt':
        return left < right;
      case 'lte':
        return left <= right;
      case 'in':
        return (expected as unknown[]).map(comparable).includes(left);
      case 'contains':
        return String(left).toLowerCase().includes(String(right).toLowerCase());
      case 'mode':
        return true;
      default:
        throw new Error(`FakePrisma does not support the "${operator}" filter`);
    }
  });
}

function matches(row: Row, where: Args = {}): boolean {
  return Object.entries(where).every(([field, condition]) => {
    if (field === 'OR') {
      return (condition as Args[]).some((branch) => matches(row, branch));
    }
    if (field === 'AND') {
      return (condition as Args[]).every((branch) => matches(row, branch));
    }
    return matchesValue(row[field], condition);
  });
}

function applyData(row: Row, data: Args): void {
  for (const [field, value] of Object.entries(data)) {
    if (
      isPlainObject(value) &&
      ('increment' in value || 'decrement' in value)
    ) {
      row[field] += (value.increment ?? 0) - (value.decrement ?? 0);
    } else {
      row[field] = value;
    }
  }
}

function sortRows(rows: Row[], orderBy: Args | Args[] | undefined): Row[] {
  if (!orderBy) return rows;
  const rules = (Array.isArray(orderBy) ? orderBy : [orderBy]).flatMap((rule) =>
    Object.entries(rule),
  );
  return [...rows].sort((a, b) => {
    for (const [field, direction] of rules) {
      const x = comparable(a[field]) as any;
      const y = comparable(b[field]) as any;
      if (x === y) continue;
      return (x < y ? -1 : 1) * (direction === 'desc' ? -1 : 1);
    }
    return 0;
  });
}

class Delegate {
  rows: Row[] = [];
  private nextId = 1;

  constructor(
    private readonly db: FakePrisma,
    private readonly name: string,
  ) {}

  private get config(): ModelConfig {
    return CONFIG[this.name] ?? {};
  }

  reset(): void {
    this.rows = [];
    this.nextId = 1;
  }

  // ---- reads ----------------------------------------------------------

  findUnique = (args: Args) => Promise.resolve(this.one(args));

  findUniqueOrThrow = (args: Args) => {
    const found = this.one(args);
    return found
      ? Promise.resolve(found)
      : Promise.reject(known('P2025', 'No record found'));
  };

  findFirst = (args: Args = {}) => Promise.resolve(this.one(args));

  findMany = (args: Args = {}) => {
    let rows = sortRows(
      this.rows.filter((row) => matches(row, args.where)),
      args.orderBy,
    );
    if (args.skip) rows = rows.slice(args.skip);
    if (args.take !== undefined) rows = rows.slice(0, args.take);
    return Promise.resolve(
      rows.map((row) => this.db.project(this.name, row, args)),
    );
  };

  count = (args: Args = {}) =>
    Promise.resolve(this.rows.filter((row) => matches(row, args.where)).length);

  private one(args: Args): Row | null {
    const found = this.rows.find((row) => matches(row, args.where));
    return found ? this.db.project(this.name, found, args) : null;
  }

  // ---- writes ---------------------------------------------------------

  create = (args: Args) => {
    const now = new Date();
    const row: Row = {
      id: this.nextId,
      createdAt: now,
      updatedAt: now,
      ...this.config.defaults?.(),
      ...args.data,
    };
    try {
      this.assertUnique(row);
      this.assertForeignKeys(row);
    } catch (error) {
      return Promise.reject(error);
    }
    this.nextId += 1;
    this.rows.push(row);
    return Promise.resolve(this.db.project(this.name, row, args));
  };

  update = (args: Args) => {
    const row = this.rows.find((candidate) => matches(candidate, args.where));
    if (!row) return Promise.reject(known('P2025', 'No record found'));
    applyData(row, args.data);
    row.updatedAt = new Date();
    return Promise.resolve(this.db.project(this.name, row, args));
  };

  updateMany = (args: Args) => {
    const targets = this.rows.filter((row) => matches(row, args.where));
    for (const row of targets) {
      applyData(row, args.data);
      row.updatedAt = new Date();
    }
    return Promise.resolve({ count: targets.length });
  };

  delete = (args: Args) => {
    const index = this.rows.findIndex((row) => matches(row, args.where));
    if (index === -1) return Promise.reject(known('P2025', 'No record found'));
    const [removed] = this.rows.splice(index, 1);
    return Promise.resolve(this.db.project(this.name, removed, args));
  };

  private assertUnique(row: Row): void {
    for (const fields of this.config.unique ?? []) {
      const clash = this.rows.some((other) =>
        fields.every((field) => other[field] === row[field]),
      );
      if (clash)
        throw known(
          'P2002',
          `Unique constraint failed on ${fields.join(', ')}`,
        );
    }
  }

  private assertForeignKeys(row: Row): void {
    for (const { field, model } of this.config.foreign ?? []) {
      if (!this.db.table(model).rows.some((other) => other.id === row[field])) {
        throw known('P2003', `Foreign key constraint failed on ${field}`);
      }
    }
  }
}

export class FakePrisma {
  private readonly tables: Record<string, Delegate> = {};

  user = this.add('user');
  genre = this.add('genre');
  book = this.add('book');
  review = this.add('review');
  space = this.add('space');
  booking = this.add('booking');
  borrowRequest = this.add('borrowRequest');

  constructor() {
    this.reset();
  }

  private add(name: string): Delegate {
    const delegate = new Delegate(this, name);
    this.tables[name] = delegate;
    return delegate;
  }

  table(name: string): Delegate {
    return this.tables[name];
  }

  // The service takes an advisory lock before a booking. Requests here run one
  // at a time, so the lock has nothing to protect and is simply accepted
  $executeRaw = () => Promise.resolve(1);

  // No rollback: every service path throws before it writes anything the
  // test could observe, and the suites assert the resulting state directly
  $transaction = (work: unknown) =>
    typeof work === 'function'
      ? (work as (tx: FakePrisma) => Promise<unknown>)(this)
      : Promise.all(work as Promise<unknown>[]);

  /** Applies a Prisma select or include to one stored row. */
  project(model: string, row: Row, args: Args): Row {
    const relations = CONFIG[model]?.relations ?? {};
    const resolve = (name: string, request: unknown) => {
      const relation = relations[name];
      const other = this.table(relation.model);
      const value =
        relation.kind === 'one'
          ? (other.rows.find(
              (candidate) => candidate.id === row[relation.key],
            ) ?? null)
          : other.rows.filter(
              (candidate) => candidate[relation.key] === row.id,
            );
      const nested = isPlainObject(request) ? request : {};
      if (Array.isArray(value)) {
        return sortRows(value, nested.orderBy).map((item) =>
          this.project(relation.model, item, nested),
        );
      }
      return value ? this.project(relation.model, value, nested) : null;
    };

    if (args.select) {
      const picked: Row = {};
      for (const [field, request] of Object.entries(args.select)) {
        if (!request) continue;
        if (field === '_count') {
          picked._count = Object.fromEntries(
            Object.keys((request as Args).select).map((name) => [
              name,
              (resolve(name, true) as Row[]).length,
            ]),
          );
        } else if (field in relations) {
          picked[field] = resolve(field, request);
        } else {
          picked[field] = row[field];
        }
      }
      return picked;
    }

    const result: Row = { ...row };
    for (const [field, request] of Object.entries(args.include ?? {})) {
      if (!request) continue;
      if (field === '_count') {
        result._count = Object.fromEntries(
          Object.keys((request as Args).select).map((name) => [
            name,
            (resolve(name, true) as Row[]).length,
          ]),
        );
      } else {
        result[field] = resolve(field, request);
      }
    }
    return result;
  }

  /** Restores the baseline data: two genres, two books, two rooms and three accounts. */
  reset(): void {
    for (const delegate of Object.values(this.tables)) delegate.reset();

    // Cost 4 keeps the suites fast. bcrypt.compare reads the cost from the hash itself
    const password = (plain: string) => bcrypt.hashSync(plain, 4);
    const rows = (table: Delegate, items: Row[]) => {
      items.forEach((item, index) => {
        table.rows.push({
          id: index + 1,
          createdAt: new Date('2026-01-01T00:00:00Z'),
          updatedAt: new Date('2026-01-01T00:00:00Z'),
          ...item,
        });
      });
    };

    rows(this.user, [
      {
        email: 'librarian@example.com',
        name: 'Lena Librarian',
        role: Role.LIBRARIAN,
        password: password('Librarian#2026'),
      },
      {
        email: 'patron@example.com',
        name: 'Paul Patron',
        role: Role.PATRON,
        password: password('Patron#2026'),
      },
      {
        email: 'other@example.com',
        name: 'Olive Other',
        role: Role.PATRON,
        password: password('Other#2026'),
      },
    ]);
    rows(this.genre, [
      { name: 'Science Fiction', slug: 'science-fiction' },
      { name: 'Fantasy', slug: 'fantasy' },
    ]);
    rows(this.book, [
      {
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '978-0-441-17271-9',
        totalCopies: 2,
        availableCopies: 2,
        genreId: 1,
        coverImage: null,
      },
      {
        title: 'The Hobbit',
        author: 'J.R.R. Tolkien',
        isbn: '978-0-547-92822-7',
        totalCopies: 1,
        availableCopies: 1,
        genreId: 2,
        coverImage: null,
      },
    ]);
    rows(this.space, [
      {
        name: 'Room A',
        kind: 'Quiet study room',
        seats: 4,
        floor: 'Ground floor',
        features: ['Whiteboard'],
      },
      {
        name: 'Room B',
        kind: 'Group room',
        seats: 6,
        floor: 'First floor',
        features: ['Projector'],
      },
    ]);
    // Keep the id counters ahead of the seeded rows
    for (const delegate of Object.values(this.tables)) {
      (delegate as unknown as { nextId: number }).nextId =
        delegate.rows.length + 1;
    }
  }
}
