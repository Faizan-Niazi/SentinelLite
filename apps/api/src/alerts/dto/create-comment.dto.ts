import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

// POST /api/v1/alerts/:id/comments — an analyst note on an alert.
export class CreateCommentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @Matches(/.*\S.*/, { message: 'body must not be blank' })
  @MaxLength(4000)
  body!: string;
}
