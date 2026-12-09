import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { Listing } from './models/Listing.js';
import { User } from './models/User.js';

if (env.NODE_ENV === 'production') throw new Error('Demo seed data is disabled in production.');

const demoData = JSON.parse(await readFile(new URL('../../demo-credentials.json', import.meta.url), 'utf8'));
const accounts = new Map();
const examples = [
  {
    owner: 'owner',
    title: 'The weekend camping kit',
    category: 'outdoor',
    description: 'A complete, well-loved setup for a weekend outside. Includes a two-person tent, sleeping pads, lantern, and compact camp stove. Everything is clean and ready to go.',
    pricePerDay: 24,
    deposit: 80,
    city: 'Brooklyn',
    address: 'Park Slope pickup',
    image: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=1100&q=85'
  },
  {
    owner: 'owner',
    title: 'Cordless drill & project set',
    category: 'tools',
    description: 'Reliable 18V cordless drill with two batteries, charger, and a tidy set of driver bits. Great for furniture, shelves, and all those little home projects.',
    pricePerDay: 15,
    deposit: 60,
    city: 'Brooklyn',
    address: 'Fort Greene pickup',
    image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1100&q=85'
  },
  {
    owner: 'owner-two',
    title: 'Pocket projector for movie night',
    category: 'electronics',
    description: 'A bright little portable projector with HDMI and USB-C cables. Pair it with a laptop for a cozy movie night or a backyard presentation.',
    pricePerDay: 28,
    deposit: 100,
    city: 'Queens',
    address: 'Astoria pickup',
    image: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1100&q=85'
  }
];

try {
  await connectDatabase();
  for (const account of demoData.accounts) {
    const passwordHash = await bcrypt.hash(account.password, 12);
    const user = await User.findOneAndUpdate(
      { email: account.email },
      {
        $set: {
          name: account.name,
          passwordHash,
          roles: ['renter', 'owner'],
          emailVerifiedAt: new Date(),
          disabledAt: null,
          'kyc.status': 'approved',
          'kyc.reviewedAt': new Date()
        }
      },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    accounts.set(account.id, user);
  }

  for (const example of examples) {
    const owner = accounts.get(example.owner);
    const { image, ...listingData } = example;
    await Listing.updateOne(
      { owner: owner.id, title: listingData.title },
      {
        $set: {
          ...listingData,
          owner: owner.id,
          location: { city: listingData.city, address: listingData.address },
          status: 'approved',
          images: [{ url: image }],
          reviewCount: 0,
          averageRating: 0
        }
      },
      { upsert: true, runValidators: true }
    );
  }

  console.log(`Seeded ${accounts.size} verified demo accounts and ${examples.length} approved sample listings.`);
  console.log('Demo account passwords are in demo-credentials.json. Keep these accounts local and never use them in production.');
} finally {
  await mongoose.disconnect();
}
