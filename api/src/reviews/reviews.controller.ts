import {
  Body,
  Controller,
  Delete,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { ParseIdPipe } from '../common/parse-id.pipe';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewsService } from './reviews.service';

// Reading reviews stays public: GET /books/:id already returns them. These two
// routes write, so both need a signed in user
@Controller()
@UseGuards(JwtAuthGuard)
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('books/:id/reviews')
  create(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIdPipe) bookId: number,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviews.create(bookId, req.user.userId, dto);
  }

  @Delete('reviews/:id')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.reviews.remove(id, req.user);
  }
}
