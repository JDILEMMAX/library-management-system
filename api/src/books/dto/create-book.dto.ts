import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../common/trim.transform';

export class CreateBookDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  author: string;

  @Transform(trim)
  @IsString()
  @Length(10, 17)
  @Matches(/^[0-9Xx-]+$/, {
    message: 'isbn may only contain digits, hyphens and a trailing X',
  })
  isbn: string;

  @IsOptional()
  @Transform(trim)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  coverImage?: string;

  @IsInt()
  @Min(1)
  @Max(10_000)
  totalCopies: number;

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  genreId: number;
}
