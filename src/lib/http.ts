// src/lib/http.ts
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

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

function makeDebugId() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const rand = Math.random().toString(16).slice(2, 8);
  return `ERR-${y}${m}${day}-${hh}${mm}${ss}-${rand}`;
}

function isDev() {
  return process.env.NODE_ENV !== "production";
}

function basicMeta(err: unknown) {
  const t = typeof err;
  const isObj = t === "object" && err !== null;
  const proto = isObj ? Object.getPrototypeOf(err) : null;
  const ctorName =
    isObj && (err as any)?.constructor?.name
      ? String((err as any).constructor.name)
      : null;

  let keys: string[] = [];
  let ownNames: string[] = [];
  try {
    if (isObj) keys = Object.keys(err as any);
  } catch {}
  try {
    if (isObj) ownNames = Object.getOwnPropertyNames(err as any);
  } catch {}

  return {
    typeof: t,
    isNull: err === null,
    isUndefined: err === undefined,
    ctorName,
    keys,
    ownPropertyNames: ownNames,
    hasStack: isObj ? typeof (err as any).stack === "string" : false,
    hasMessage: isObj ? typeof (err as any).message === "string" : false,
    hasName: isObj ? typeof (err as any).name === "string" : false,
    protoCtorName: proto?.constructor?.name
      ? String(proto.constructor.name)
      : null,
  };
}

function safeErrorShape(err: unknown) {
  const meta = basicMeta(err);

  const base: any = { meta };

  if (err instanceof Error) {
    base.name = err.name;
    base.message = err.message;
    base.stack = err.stack;
    return base;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    base.prisma = {
      type: "PrismaClientKnownRequestError",
      code: err.code,
      meta: err.meta,
      clientVersion: err.clientVersion,
    };
    base.message = err.message;
    return base;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    base.prisma = { type: "PrismaClientValidationError" };
    base.message = (err as any)?.message;
    base.stack = (err as any)?.stack;
    return base;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    base.prisma = {
      type: "PrismaClientInitializationError",
      clientVersion: err.clientVersion,
    };
    base.message = (err as any)?.message;
    base.stack = (err as any)?.stack;
    return base;
  }

  if (err instanceof Prisma.PrismaClientRustPanicError) {
    base.prisma = { type: "PrismaClientRustPanicError" };
    base.message = (err as any)?.message;
    base.stack = (err as any)?.stack;
    return base;
  }

  if (meta.ctorName && meta.hasMessage) {
    base.name = (err as any).name;
    base.message = (err as any).message;
    base.stack = (err as any).stack;
    try {
      base.props = { ...(err as any) };
    } catch {}
    return base;
  }

  try {
    base.value = err;
  } catch {
    base.value = "[unserializable]";
  }

  return base;
}

export function prismaErrorToResponse(err: unknown) {
  const debugId = makeDebugId();

  // ✅ ESCAPE HATCH: si alguien tiró un Response/NextResponse, devolvelo tal cual
  if (err instanceof Response) {
    // eslint-disable-next-line no-console
    console.error(`[${debugId}] thrown Response/NextResponse`);
    return err as any;
  }

  try {
    // eslint-disable-next-line no-console
    console.error(`[${debugId}] raw:`, err);
    // eslint-disable-next-line no-console
    console.error(`[${debugId}] shape:`, safeErrorShape(err));
  } catch {}

  const debugDetails = isDev()
    ? { debugId, debug: safeErrorShape(err) }
    : { debugId };

  if (err instanceof HttpError) {
    const { status, message, details } = err;

    const mergedDetails =
      details == null
        ? debugDetails
        : isDev()
          ? { ...(details as any), ...debugDetails }
          : { ...(details as any), debugId };

    if (status === 400) return badRequest(message, mergedDetails);
    if (status === 401) return unauthorized(message);
    if (status === 403) return forbidden(message);
    if (status === 404) return notFound(message);
    if (status === 409) return conflict(message, mergedDetails);
    return serverError(message, mergedDetails);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      const details = isDev()
        ? { ...debugDetails, prisma: { code: err.code, meta: err.meta } }
        : { debugId };
      return conflict("Unique constraint failed", details);
    }
    if (err.code === "P2025") {
      return notFound("Record not found");
    }
    return serverError("Database error", isDev() ? debugDetails : { debugId });
  }

  if (
    err instanceof Prisma.PrismaClientValidationError ||
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    return serverError("Database error", isDev() ? debugDetails : { debugId });
  }

  return serverError(
    "Internal server error",
    isDev() ? debugDetails : { debugId },
  );
}
