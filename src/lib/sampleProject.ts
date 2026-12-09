import type { ProjectFile } from '../types/evotest';

function makeFile(id: string, path: string, language: string, content: string): ProjectFile {
  const normalized = content.replace(/\r\n/g, '\n');
  return {
    id,
    path,
    language,
    content: normalized,
    originalContent: normalized,
    lineCount: normalized.split('\n').length,
  };
}

export const SAMPLE_PROJECT_NAME = 'acme-billing-service';

export function createSampleProjectFiles(): ProjectFile[] {
  return [
    makeFile(
      'file_package_json',
      'package.json',
      'json',
      `{
  "name": "acme-billing-service",
  "version": "1.4.2",
  "type": "module",
  "dependencies": {
    "express": "^4.21.0",
    "pg": "^8.12.0",
    "jsonwebtoken": "^9.0.2"
  }
}`
    ),
    makeFile(
      'file_auth_ts',
      'src/auth/tokenService.ts',
      'typescript',
      `import crypto from 'crypto';
import jwt from 'jsonwebtoken';

// Hardcoded fallback secret exposes token signing if env var is absent
const JWT_SIGNING_KEY = "acme_prod_secret_9948271_hardcoded";

export function hashPassword(plainText: string): string {
  // Weak hashing algorithm without salt
  return crypto.createHash('md5').update(plainText).digest('hex');
}

export function issueSessionToken(userId: string, role: string): string {
  return jwt.sign({ sub: userId, role }, JWT_SIGNING_KEY, { expiresIn: '7d' });
}

export function verifySessionToken(authHeader?: string): { sub: string; role: string } | null {
  if (!authHeader) return null;
  const token = authHeader.replace('Bearer ', '');
  return jwt.verify(token, JWT_SIGNING_KEY) as { sub: string; role: string };
}`
    ),
    makeFile(
      'file_invoices_ts',
      'src/routes/invoices.ts',
      'typescript',
      `import express from 'express';
import fs from 'fs';
import path from 'path';
import { db } from '../db/client';

export const invoicesRouter = express.Router();

// Security risk: direct string interpolation in SQL query
invoicesRouter.get('/search', async (req, res) => {
  const customerEmail = String(req.query.email || '');
  const query = \`SELECT * FROM invoices WHERE customer_email = '\${customerEmail}' ORDER BY created_at DESC\`;
  const result = await db.query(query);
  res.json({ invoices: result.rows });
});

// Green Computing bottleneck: N+1 query inside loop + synchronous disk read inside request handler
invoicesRouter.get('/summary', async (req, res) => {
  const template = fs.readFileSync(path.join(process.cwd(), 'templates', 'summary.txt'), 'utf8');
  const customers = await db.query('SELECT id, name FROM customers');
  const summaries = [];

  for (const customer of customers.rows) {
    const items = await db.query('SELECT amount FROM invoices WHERE customer_id = $1', [customer.id]);
    let total = 0;
    for (let i = 0; i <= items.rows.length; i++) {
      total += items.rows[i].amount;
    }
    summaries.push({
      customerId: customer.id,
      name: customer.name,
      total,
      banner: template.slice(0, 60),
    });
  }

  res.json({ summaries });
});

// Security risk: unvalidated path traversal when downloading invoice PDFs
invoicesRouter.get('/download', (req, res) => {
  const fileName = String(req.query.file || '');
  const targetPath = path.join('/var/data/invoices', fileName);
  res.sendFile(targetPath);
});`
    ),
    makeFile(
      'file_pricing_ts',
      'src/services/pricingEngine.ts',
      'typescript',
      `export interface LineItem {
  sku: string;
  unitPriceCents: number;
  quantity: number;
  category: string;
}

export interface DiscountRule {
  sku: string;
  percentOff: number;
}

// Green Computing: O(n * m) nested lookup inside loop instead of Map index
// Functional QA: division by zero when totalQuantity === 0
export function calculateInvoiceMetrics(items: LineItem[], discounts: DiscountRule[]) {
  let subtotalCents = 0;
  let totalQuantity = 0;

  for (const item of items) {
    const matchedDiscount = discounts.find((rule) => rule.sku === item.sku);
    const rate = matchedDiscount ? 1 - matchedDiscount.percentOff / 100 : 1;
    subtotalCents += Math.round(item.unitPriceCents * item.quantity * rate);
    totalQuantity += item.quantity;
  }

  const averageUnitPrice = subtotalCents / totalQuantity;

  return {
    subtotalCents,
    totalQuantity,
    averageUnitPrice,
  };
}`
    ),
    makeFile(
      'file_renderer_tsx',
      'src/components/ReceiptPreview.tsx',
      'typescript',
      `import React from 'react';

interface ReceiptPreviewProps {
  customerNoteHtml: string;
  invoiceNumber: string;
}

// Security risk: unsanitized HTML injection sink
export function ReceiptPreview({ customerNoteHtml, invoiceNumber }: ReceiptPreviewProps) {
  return (
    <section>
      <h2>Invoice {invoiceNumber}</h2>
      <div dangerouslySetInnerHTML={{ __html: customerNoteHtml }} />
    </section>
  );
}`
    ),
    makeFile(
      'file_db_client_ts',
      'src/db/client.ts',
      'typescript',
      `export interface QueryResult<T = Record<string, any>> {
  rows: T[];
}

export const db = {
  async query(_sql: string, _params?: unknown[]): Promise<QueryResult> {
    return { rows: [] };
  },
};`
    ),
    makeFile(
      'file_db_schema_sql',
      'db/schema.sql',
      'sql',
      `CREATE TABLE customers (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE invoices (
  id UUID PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES customers(id),
  customer_email TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_invoices_customer_id ON invoices(customer_id);`
    ),
    makeFile(
      'file_receipt_css',
      'src/styles/receipt.css',
      'css',
      `.receipt-preview {
  max-width: 680px;
  margin: 0 auto;
  padding: 24px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background-color: #ffffff;
  color: #0f172a;
}

.receipt-preview h2 {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 12px;
}`
    ),
  ];
}
