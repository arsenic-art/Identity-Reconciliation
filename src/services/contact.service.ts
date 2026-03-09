import { PrismaClient, Contact } from "@prisma/client";
import { IdentifyResponse } from "../types";

const prisma = new PrismaClient();

export async function identifyContact(
    email: string | undefined,
    phoneNumber: string | undefined
): Promise<IdentifyResponse> {
    return prisma.$transaction(async (tx) => {
        const whereConditions: any[] = [];
        if (email) whereConditions.push({ email });
        if (phoneNumber) whereConditions.push({ phoneNumber });

        const matchedContacts = await tx.contact.findMany({
            where: {
                OR: whereConditions,
                deletedAt: null,
            },
            orderBy: { createdAt: "asc" },
        });

        if (matchedContacts.length === 0) {
            const newContact = await tx.contact.create({
                data: {
                    email: email || null,
                    phoneNumber: phoneNumber || null,
                    linkPrecedence: "primary",
                    linkedId: null,
                },
            });

            return buildResponse(newContact, []);
        }

        const primaryIds = new Set<number>();
        const primaryMap = new Map<number, Contact>();

        for (const contact of matchedContacts) {
            let primaryContact: Contact;

            if (contact.linkPrecedence === "primary") {
                primaryContact = contact;
            } else {
                const linked = await tx.contact.findUnique({
                    where: { id: contact.linkedId! },
                });
                if (!linked) {
                    primaryContact = contact;
                } else {
                    primaryContact = linked;
                }
            }

            if (!primaryMap.has(primaryContact.id)) {
                primaryMap.set(primaryContact.id, primaryContact);
            }
            primaryIds.add(primaryContact.id);
        }

        const allPrimaries = Array.from(primaryMap.values()).sort(
            (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
        );

        const globalPrimary = allPrimaries[0];

        if (allPrimaries.length > 1) {
            for (let i = 1; i < allPrimaries.length; i++) {
                const demotedPrimary = allPrimaries[i];

                await tx.contact.update({
                    where: { id: demotedPrimary.id },
                    data: {
                        linkPrecedence: "secondary",
                        linkedId: globalPrimary.id,
                        updatedAt: new Date(),
                    },
                });

                await tx.contact.updateMany({
                    where: { linkedId: demotedPrimary.id },
                    data: {
                        linkedId: globalPrimary.id,
                        updatedAt: new Date(),
                    },
                });
            }
        }
        const allGroupContacts = await tx.contact.findMany({
            where: {
                OR: [{ id: globalPrimary.id }, { linkedId: globalPrimary.id }],
                deletedAt: null,
            },
            orderBy: { createdAt: "asc" },
        });

        const existingEmails = new Set(
            allGroupContacts.map((c) => c.email).filter(Boolean)
        );
        const existingPhones = new Set(
            allGroupContacts.map((c) => c.phoneNumber).filter(Boolean)
        );

        const isNewEmail = email && !existingEmails.has(email);
        const isNewPhone = phoneNumber && !existingPhones.has(phoneNumber);

        if (isNewEmail || isNewPhone) {
            const newSecondary = await tx.contact.create({
                data: {
                    email: email || null,
                    phoneNumber: phoneNumber || null,
                    linkPrecedence: "secondary",
                    linkedId: globalPrimary.id,
                },
            });

            allGroupContacts.push(newSecondary);
        }

        const secondaries = allGroupContacts.filter(
            (c) => c.id !== globalPrimary.id
        );

        return buildResponse(globalPrimary, secondaries);
    });
}

function buildResponse(
    primary: Contact,
    secondaries: Contact[]
): IdentifyResponse {
    const emails: string[] = [];
    if (primary.email) emails.push(primary.email);
    for (const c of secondaries) {
        if (c.email && !emails.includes(c.email)) {
            emails.push(c.email);
        }
    }

    const phoneNumbers: string[] = [];
    if (primary.phoneNumber) phoneNumbers.push(primary.phoneNumber);
    for (const c of secondaries) {
        if (c.phoneNumber && !phoneNumbers.includes(c.phoneNumber)) {
            phoneNumbers.push(c.phoneNumber);
        }
    }

    return {
        contact: {
            primaryContatctId: primary.id,
            emails,
            phoneNumbers,
            secondaryContactIds: secondaries.map((c) => c.id),
        },
    };
}
