import { BorrowStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class QueryBorrowRequestsDto {
  @IsOptional()
  @IsEnum(BorrowStatus)
  status?: BorrowStatus;
}
