import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ParseIdPipe } from '../common/parse-id.pipe';
import { BorrowRequestsService } from './borrow-requests.service';
import { CreateBorrowRequestDto } from './dto/create-borrow-request.dto';
import { QueryBorrowRequestsDto } from './dto/query-borrow-requests.dto';
import { UpdateBorrowStatusDto } from './dto/update-borrow-status.dto';

// Patron routes: every request is scoped to the signed in user
@Controller('borrow-requests')
@UseGuards(JwtAuthGuard)
export class BorrowRequestsController {
  constructor(private readonly borrowRequests: BorrowRequestsService) {}

  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateBorrowRequestDto,
  ) {
    return this.borrowRequests.create(req.user.userId, dto);
  }

  @Get()
  findMine(@Req() req: AuthenticatedRequest) {
    return this.borrowRequests.findMine(req.user.userId);
  }

  // Patrons may cancel their own request. Every other move belongs to librarians
  @Patch(':id')
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateBorrowStatusDto,
  ) {
    return this.borrowRequests.cancelOwn(id, req.user.userId, dto);
  }
}

// Librarian routes reuse the same guards as the catalog write routes
@Controller('admin/borrow-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.LIBRARIAN)
export class AdminBorrowRequestsController {
  constructor(private readonly borrowRequests: BorrowRequestsService) {}

  @Get()
  findAll(@Query() query: QueryBorrowRequestsDto) {
    return this.borrowRequests.findAll(query);
  }

  @Patch(':id')
  updateStatus(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateBorrowStatusDto,
  ) {
    return this.borrowRequests.updateStatus(id, dto);
  }
}
