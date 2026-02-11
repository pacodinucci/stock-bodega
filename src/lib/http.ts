import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

/**
 * Error tipado para usar en services (throw new HttpError(...))
 * y que el route lo convierta con prismaErrorToResponse.
 */
export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json({ data, error: null }, { status: 200, ...init });
}

export function created(data: unknown, init?: ResponseInit) {
  return NextResponse.json({ data, error: null }, { status: 201, ...init });
}

export function badRequest(message: string, details?: unknown) {
  return NextResponse.json(
    { data: null, error: { message, details } },
    { status: 400 },
  );
}

export function unauthorized(message = "Unauthorized") {
  return NextResponse.json({ data: null, error: { message } }, { status: 401 });
}

export function forbidden(message = "Forbidden") {
  return NextResponse.json({ data: null, error: { message } }, { status: 403 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ data: null, error: { message } }, { status: 404 });
}

export function conflict(message: string, details?: unknown) {
  return NextResponse.json(
    { data: null, error: { message, details } },
    { status: 409 },
  );
}

export function serverError(
  message = "Internal server error",
  details?: unknown,
) {
  return NextResponse.json(
    { data: null, error: { message, details } },
    { status: 500 },
  );
}

/**
 * Convertidor único de errores -> Response
 * - HttpError (services)
 * - Prisma known errors
 * - fallback 500
 */
export function prismaErrorToResponse(err: unknown) {
  // ✅ nuestros errores de dominio (services)
  if (err instanceof HttpError) {
    const { status, message, details } = err;
    if (status === 400) return badRequest(message, details);
    if (status === 401) return unauthorized(message);
    if (status === 403) return forbidden(message);
    if (status === 404) return notFound(message);
    if (status === 409) return conflict(message, details);
    return serverError(message, details);
  }

  // ✅ Prisma
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // Unique constraint
    if (err.code === "P2002") {
      return conflict("Unique constraint failed", err.meta);
    }
    // Record not found
    if (err.code === "P2025") {
      return notFound("Record not found");
    }
  }

  // opcional: loguear para debug real
  // console.error(err);

  return serverError("Internal server error");
}
