import { IsInt, Max, Min } from 'class-validator';

// Only the book id is accepted. The title, author and status are set by the server
export class CreateBorrowRequestDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  bookId: number;
}
