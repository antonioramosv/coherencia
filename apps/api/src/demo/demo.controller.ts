import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { EntrarEnDemoDto, EstadoDemoDto } from '../comun/dto.ts';
import { type Peticion, ponerCookie, Publico } from '../comun/permisos.ts';
import { DemoService } from './demo.service.ts';

@Controller('demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Publico() @Get() @ZodResponse({ type: EstadoDemoDto })
  estado(@Req() req: Peticion) {
    return this.demo.estado(req.usuario);
  }

  @Publico() @Post() @HttpCode(204)
  async entrar(@Req() req: Peticion, @Body() { personaje, nueva }: EntrarEnDemoDto, @Res({ passthrough: true }) res: Response) {
    ponerCookie(res, await this.demo.entrar(req, personaje, nueva), true);
  }
}
