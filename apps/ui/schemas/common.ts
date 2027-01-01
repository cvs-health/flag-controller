import { z } from 'zod';

export const descriptionFieldSchema = z.string().min(1, 'Description is required.');
