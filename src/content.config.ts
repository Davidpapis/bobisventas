import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

// Colección pública de propiedades en venta (NUNCA incluir datos privados del propietario aquí)
const properties = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/properties' }),
  schema: z.object({
    slug: z.string().min(2),
    refCode: z.string().min(2).max(40),
    source: z.enum(['personal', 'resales']).default('personal'),
    sortOrder: z.number().int().default(100),
    isActive: z.boolean().default(true),
    featured: z.boolean().default(false),
    status: z.enum(['available', 'reserved', 'sold']).default('available'),
    priceEur: z.number().int().min(0).default(0),
    propertyType: z
      .enum(['apartment', 'studio', 'penthouse', 'duplex', 'villa', 'townhouse', 'commercial'])
      .default('apartment'),
    zone: z.string().min(2).default('Marbella Centro'),
    bedrooms: z.number().int().min(0).max(15).default(2),
    bathrooms: z.number().min(0).max(15).default(2),
    builtSqm: z.number().int().min(0).default(0),
    terraceSqm: z.number().int().min(0).optional().default(0),
    plotSqm: z.number().int().min(0).optional().default(0),
    seaView: z.boolean().default(false),
    beachfront: z.boolean().default(false),
    hasPool: z.boolean().default(false),
    hasGarage: z.boolean().default(false),
    orientation: z.string().optional().default(''),
    energyRating: z.string().optional().default(''),
    location: z.object({
      address: z.string().default('Marbella, Málaga'),
      latitude: z.number().default(36.5099),
      longitude: z.number().default(-4.8862),
    }),
    contentEs: z.object({
      title: z.string().min(5).max(140),
      summary: z.string().max(260).optional().default(''),
      description: z.string().optional().default(''),
      features: z.array(z.string()).default([]),
    }),
    contentEn: z.object({
      title: z.string().min(5).max(140),
      summary: z.string().max(260).optional().default(''),
      description: z.string().optional().default(''),
      features: z.array(z.string()).default([]),
    }),
    coverImage: z.string().optional().default(''),
    gallery: z.array(z.string()).default([]),
    legacyWpUrl: z.string().optional().default(''),
  }),
});

const faqs = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/faqs' }),
  schema: z.object({
    slug: z.string().min(2),
    section: z.enum(['sales', 'rentals']).default('sales'),
    order: z.number().int().default(10),
    questionEs: z.string().min(5).max(180),
    answerEs: z.string().min(20).max(900),
    questionEn: z.string().min(5).max(180),
    answerEn: z.string().min(20).max(900),
  }),
});

export const collections = {
  properties,
  faqs,
};
