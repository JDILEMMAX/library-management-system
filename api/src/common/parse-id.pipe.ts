import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const MAX_INT32 = 2_147_483_647;

@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException('id must be a positive integer');
    }
    const id = Number(value);
    if (id < 1 || id > MAX_INT32) {
      throw new BadRequestException('id must be a positive integer');
    }
    return id;
  }
}
