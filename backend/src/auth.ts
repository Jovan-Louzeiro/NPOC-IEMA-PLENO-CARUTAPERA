import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "./config.js";

export interface AuthRequest extends Request {
  user?: { id: string; usuario: string };
}

export function signToken(payload: { id: string; usuario: string }) {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: "8h" });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Não autenticado." });
    return;
  }
  try {
    req.user = jwt.verify(header.slice(7), config.jwtSecret) as { id: string; usuario: string };
    next();
  } catch {
    res.status(401).json({ error: "Sessão inválida ou expirada." });
  }
}
