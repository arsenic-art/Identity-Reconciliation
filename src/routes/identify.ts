import { Router, Request, Response } from "express";
import { identifyContact } from "../services/contact.service";
import { IdentifyRequest } from "../types";

const router = Router();

/**
 * POST /identify
 *
 * Accepts { email?, phoneNumber? } and returns consolidated contact info.
 */
router.post("/", async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, phoneNumber } = req.body as IdentifyRequest;

        // Normalize phoneNumber: accept number or string, store as string
        const normalizedPhone = phoneNumber != null ? String(phoneNumber) : undefined;

        // Validate: at least one field must be provided
        if (!email && !normalizedPhone) {
            res.status(400).json({
                error: "At least one of 'email' or 'phoneNumber' must be provided.",
            });
            return;
        }

        const result = await identifyContact(email, normalizedPhone);

        res.status(200).json(result);
    } catch (error) {
        console.error("Error in /identify:", error);
        res.status(500).json({ error: "Internal server error." });
    }
});

export default router;
