import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../common/trim.transform';

export const MAX_COMMENT_LENGTH = 1000;

// bookId comes from the route and userId from the token, so neither is accepted here
export class CreateReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_COMMENT_LENGTH)
  comment?: string;
}
