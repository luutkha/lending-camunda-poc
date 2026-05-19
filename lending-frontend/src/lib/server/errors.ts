import 'server-only';

import { NextResponse } from 'next/server';

type UnknownPayload = unknown;

function isPayloadRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export class RouteError extends Error {
  status: number;
  payload: UnknownPayload;

  constructor(status: number, payload?: UnknownPayload, fallbackMessage?: string) {
    const objectMessage =
      isPayloadRecord(payload) && typeof payload.message === 'string'
        ? payload.message
        : null;
    const message =
      typeof payload === 'string'
        ? payload
        : objectMessage || fallbackMessage || 'Request failed';
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

export function routeErrorResponse(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof RouteError) {
    if (typeof error.payload === 'string') {
      return new NextResponse(error.payload, { status: error.status });
    }

    return NextResponse.json(
      (isPayloadRecord(error.payload) ? error.payload : null) ?? { message: error.message },
      { status: error.status }
    );
  }

  console.error(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
