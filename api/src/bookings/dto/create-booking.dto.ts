import { Transform } from 'class-transformer';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';
import { trim } from '../../common/trim.transform';

// The same four fields the booking form on the client already collects
export class CreateBookingDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  spaceId: number;

  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must use the YYYY-MM-DD format' })
  date: string;

  @Transform(trim)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'startTime must use the HH:MM format',
  })
  startTime: string;

  @Transform(trim)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'endTime must use the HH:MM format',
  })
  endTime: string;
}
