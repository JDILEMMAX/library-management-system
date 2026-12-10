import { Type } from 'class-transformer';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';

export class QueryAvailabilityDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  spaceId: number;

  // First day of the seven day window, normally a Monday. Whether it is a real
  // calendar day is checked in the service
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'weekStart must use the YYYY-MM-DD format',
  })
  weekStart: string;
}
