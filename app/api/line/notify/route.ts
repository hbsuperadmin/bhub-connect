import { NextRequest, NextResponse } from 'next/server';

interface NotifyBody {
  to?: string;
  message: string;
}

export async function POST(req: NextRequest) {
  try {
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const defaultTarget = process.env.LINE_DEFAULT_TARGET_ID;

    if (!token) {
      return NextResponse.json(
        { error: 'Missing LINE_CHANNEL_ACCESS_TOKEN' },
        { status: 500 }
      );
    }

    const body = (await req.json()) as NotifyBody;
    const targetId = body.to || defaultTarget;

    if (!targetId) {
      return NextResponse.json(
        { error: 'Missing recipient ID' },
        { status: 400 }
      );
    }

    if (!body.message || !body.message.trim()) {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: targetId,
        messages: [
          {
            type: 'text',
            text: body.message.trim(),
          },
        ],
      }),
    });

    if (!lineRes.ok) {
      const errText = await lineRes.text();
      return NextResponse.json(
        { error: 'LINE API error', detail: errText },
        { status: lineRes.status }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to send LINE notification' },
      { status: 500 }
    );
  }
}