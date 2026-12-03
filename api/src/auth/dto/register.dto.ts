import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { trim, trimLowercase } from '../../common/trim.transform';

export class RegisterDto {
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  // bcrypt only hashes the first 72 bytes, so longer inputs are rejected
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
