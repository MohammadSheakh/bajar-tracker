import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InviteFamilyDto } from './dto/invite-family.dto';
import { FamilyService } from './family.service';

@UseGuards(JwtAuthGuard)
@Controller('family')
export class FamilyController {
  constructor(private readonly familyService: FamilyService) {}

  @Get()
  getOverview(@CurrentUser() user: AuthUser) {
    return this.familyService.getOverview(user.id);
  }

  @Post('invitations')
  invite(@CurrentUser() user: AuthUser, @Body() dto: InviteFamilyDto) {
    return this.familyService.inviteByEmails(user.id, dto);
  }

  @Post('invitations/:id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.familyService.accept(user.id, id);
  }

  @Post('invitations/:id/decline')
  decline(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.familyService.decline(user.id, id);
  }

  @Delete('invitations/:id')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.familyService.cancel(user.id, id);
  }

  @Delete('members/:id')
  removeMember(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.familyService.removeMember(user.id, id);
  }
}

