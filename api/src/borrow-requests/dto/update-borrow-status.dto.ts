import { BorrowStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_LOAN_DAYS = 14;
export const MAX_LOAN_DAYS = 60;

// There is deliberately no fineAmount or returnDate here. Both are computed by the server
export class UpdateBorrowStatusDto {
  @IsEnum(BorrowStatus)
  status: BorrowStatus;

  // Only meaningful when marking a request BORROWED
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_LOAN_DAYS)
  loanDays?: number;
}
