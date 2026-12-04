import { getJakartaDay } from "@/libs/AbsenceUtils";
import prisma from "@/libs/Prisma";
import { Prisma } from "@/generated/prisma/client";

export interface GuestBookParticipantInput {
  name: string;
  phone: string | null;
  desc: string | null;
}

export interface ParsedGuestBook {
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  date_come: Date;
  status_come: boolean;
  desc: string | null;
  result_desc: string | null;
  file: string | null;
  participants: GuestBookParticipantInput[];
}

function nullableText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isOptionalText(value: unknown) {
  return value === undefined || value === null || typeof value === "string";
}

function parseParticipants(
  value: unknown,
): GuestBookParticipantInput[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;

  const participants: GuestBookParticipantInput[] = [];
  for (const participant of value) {
    if (!participant || typeof participant !== "object") {
      return null;
    }

    const item = participant as Record<string, unknown>;
    if (typeof item.name !== "string" || !item.name.trim()) return null;
    if (!isOptionalText(item.phone) || !isOptionalText(item.desc)) return null;
    participants.push({
      name: item.name.trim(),
      phone: nullableText(item.phone),
      desc: nullableText(item.desc),
    });
  }
  return participants;
}

export function parseGuestBook(body: unknown): ParsedGuestBook | null {
  if (!body || typeof body !== "object") return null;
  const data = body as Record<string, unknown>;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const dateCome = new Date(
    typeof data.date_come === "string" ? data.date_come : "",
  );
  const participants = parseParticipants(data.GbookParticipants);

  if (!name || Number.isNaN(dateCome.getTime()) || !participants) return null;
  if (
    ![
      data.phone,
      data.email,
      data.address,
      data.desc,
      data.result_desc,
    ].every(isOptionalText)
  ) {
    return null;
  }
  if (
    data.status_come !== undefined &&
    typeof data.status_come !== "boolean"
  ) {
    return null;
  }
  if (
    data.file !== undefined &&
    data.file !== null &&
    typeof data.file !== "string"
  ) {
    return null;
  }

  return {
    name,
    phone: nullableText(data.phone),
    email: nullableText(data.email),
    address: nullableText(data.address),
    date_come: dateCome,
    status_come: data.status_come ?? true,
    desc: nullableText(data.desc),
    result_desc: nullableText(data.result_desc),
    file: nullableText(data.file),
    participants,
  };
}

export function normalizeGuestPhone(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("62")) {
    digits = digits.slice(2);
    if (digits.startsWith("0")) digits = digits.slice(1);
    return `0${digits}`;
  }
  if (digits.startsWith("8")) return `0${digits}`;
  return digits;
}

export async function createGuestBookOncePerDay(data: ParsedGuestBook) {
  const normalizedPhone = data.phone ? normalizeGuestPhone(data.phone) : "";
  const { start, end } = getJakartaDay(data.date_come);
  const { participants, ...guestBookData } = data;

  return prisma.$transaction(
    async (transaction) => {
      if (normalizedPhone) {
        const existingEntries = await transaction.guestBook.findMany({
          where: {
            status: true,
            date_come: { gte: start, lt: end },
            phone: { not: null },
          },
          select: { phone: true },
        });
        const alreadyRegistered = existingEntries.some(
          (entry) =>
            entry.phone &&
            normalizeGuestPhone(entry.phone) === normalizedPhone,
        );
        if (alreadyRegistered) return false;
      }

      await transaction.guestBook.create({
        data: {
          ...guestBookData,
          GbookParticipants: { create: participants },
        },
      });
      return true;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      timeout: 10000,
    },
  );
}
