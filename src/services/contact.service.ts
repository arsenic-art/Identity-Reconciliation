import { PrismaClient, Contact } from "@prisma/client";
import { IdentifyResponse } from "../types";

const prisma = new PrismaClient();

/**
 * Core identity reconciliation logic.
 *
 * 1. Find all contacts matching the incoming email OR phoneNumber.
 * 2. Resolve each match to its primary contact.
 * 3. If no matches → create a new primary contact.
 * 4. If all matches share one primary → optionally create a secondary for new info.
 * 5. If matches span multiple primaries → merge groups (oldest stays primary).
 * 6. Build and return the consolidated response.
 */
export async function identifyContact(
    email: string | undefined,
    phoneNumber: string | undefined
): Promise<IdentifyResponse> {
    return prisma.$transaction(async (tx) => {
        // ── Step 1: Find existing contacts matching email OR phoneNumber ──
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

        // ── Step 2: No matches → create new primary contact ──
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

        // ── Step 3: Resolve all matches to their primary contacts ──
        const primaryIds = new Set<number>();
        const primaryMap = new Map<number, Contact>();

        for (const contact of matchedContacts) {
            let primaryContact: Contact;

            if (contact.linkPrecedence === "primary") {
                primaryContact = contact;
            } else {
                // Follow linkedId to find the primary
                const linked = await tx.contact.findUnique({
                    where: { id: contact.linkedId! },
                });
                if (!linked) {
                    // Orphan secondary — treat itself as primary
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

        // ── Step 4: If multiple primary groups exist → merge them ──
        const allPrimaries = Array.from(primaryMap.values()).sort(
            (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
        );

        const globalPrimary = allPrimaries[0]; // oldest becomes the one true primary

        if (allPrimaries.length > 1) {
            // Convert other primaries into secondaries pointing to globalPrimary
            for (let i = 1; i < allPrimaries.length; i++) {
                const demotedPrimary = allPrimaries[i];

                // Demote this primary to secondary
                await tx.contact.update({
                    where: { id: demotedPrimary.id },
                    data: {
                        linkPrecedence: "secondary",
                        linkedId: globalPrimary.id,
                        updatedAt: new Date(),
                    },
                });

                // Re-point all contacts that were linked to the demoted primary
                await tx.contact.updateMany({
                    where: { linkedId: demotedPrimary.id },
                    data: {
                        linkedId: globalPrimary.id,
                        updatedAt: new Date(),
                    },
                });
            }
        }

        // ── Step 5: Check if request introduces new information ──
        // Gather all contacts in the (now merged) group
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
            // Create a secondary contact with the new information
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

        // ── Step 6: Build the final response ──
        const secondaries = allGroupContacts.filter(
            (c) => c.id !== globalPrimary.id
        );

        return buildResponse(globalPrimary, secondaries);
    });
}

/**
 * Build the consolidated response object.
 */
function buildResponse(
    primary: Contact,
    secondaries: Contact[]
): IdentifyResponse {
    // Collect unique emails — primary's email first
    const emails: string[] = [];
    if (primary.email) emails.push(primary.email);
    for (const c of secondaries) {
        if (c.email && !emails.includes(c.email)) {
            emails.push(c.email);
        }
    }

    // Collect unique phone numbers — primary's phone first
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
