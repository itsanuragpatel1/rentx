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

const legacyDemoTitles = [
  'The weekend camping kit',
  'Cordless drill & project set',
  'Pocket projector for movie night'
];

const examples = [
  {
    owner: 'owner',
    title: 'Quechua 3-Person Trekking & Camping Kit',
    category: 'outdoor',
    description: 'Complete Coorg and Western Ghats weekend trekking setup with a waterproof 3-person dome tent, two foam sleeping mats, rechargeable camp lantern, and compact gas stove.',
    pricePerDay: 450,
    deposit: 2000,
    allowBuy: true,
    buyPrice: 6800,
    bookingMode: 'instant',
    city: 'Bengaluru',
    address: '100 Feet Road, Indiranagar',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857052/rental-marketplace/seed/rivazy9vlsos7v0v7u2o.jpg',
      publicId: 'rental-marketplace/seed/rivazy9vlsos7v0v7u2o'
    }
  },
  {
    owner: 'owner',
    title: 'Bosch 18V Cordless Hammer Drill & Bit Kit',
    category: 'tools',
    description: 'Heavy-duty 18V cordless hammer drill with two lithium-ion battery packs, fast charger, and a complete masonry, wood, and screwdriver bit case for home DIY projects.',
    pricePerDay: 300,
    deposit: 1500,
    allowBuy: true,
    buyPrice: 5400,
    bookingMode: 'approval',
    city: 'Pune',
    address: 'Lane 6, Koregaon Park',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857053/rental-marketplace/seed/nkc81ub3oirjkfo3lxr8.jpg',
      publicId: 'rental-marketplace/seed/nkc81ub3oirjkfo3lxr8'
    }
  },
  {
    owner: 'owner-two',
    title: 'BenQ Full HD Portable Cinema Projector',
    category: 'electronics',
    description: 'Bright 1080p portable home projector with tabletop tripod, HDMI cable, and USB-C adapter. Great for terrace movie nights, IPL screenings, or family events.',
    pricePerDay: 650,
    deposit: 3500,
    allowBuy: true,
    buyPrice: 18500,
    bookingMode: 'instant',
    city: 'Mumbai',
    address: 'Pali Hill, Bandra West',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857054/rental-marketplace/seed/pmwhxdylrp3ygge8blfc.jpg',
      publicId: 'rental-marketplace/seed/pmwhxdylrp3ygge8blfc'
    }
  },
  {
    owner: 'owner-two',
    title: 'Sony Alpha Mirrorless Camera with 28-70mm Lens',
    category: 'electronics',
    description: 'Full-frame mirrorless camera with 28-70mm zoom lens, petal lens hood, strap, and dual batteries. Ideal for weddings, travel shoots, and creator reels.',
    pricePerDay: 1400,
    deposit: 8000,
    allowBuy: true,
    buyPrice: 58000,
    bookingMode: 'approval',
    city: 'New Delhi',
    address: 'Hauz Khas Village, South Delhi',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857055/rental-marketplace/seed/rr8whh8eu7dukvdvhgan.jpg',
      publicId: 'rental-marketplace/seed/rr8whh8eu7dukvdvhgan'
    }
  },
  {
    owner: 'owner',
    title: 'JBL PartyBox 310 Portable Bluetooth Speaker',
    category: 'events',
    description: 'High-power 240W portable party speaker with dynamic light ring, mic/guitar inputs, and 18-hour battery backup for house parties, sangeet nights, and rooftop gatherings.',
    pricePerDay: 900,
    deposit: 4000,
    allowBuy: true,
    buyPrice: 28900,
    bookingMode: 'approval',
    city: 'Hyderabad',
    address: 'Road No. 36, Jubilee Hills',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857056/rental-marketplace/seed/ihvbbeczcya7lvofsqme.jpg',
      publicId: 'rental-marketplace/seed/ihvbbeczcya7lvofsqme'
    }
  },
  {
    owner: 'owner-two',
    title: 'Karcher High-Pressure Washer & Patio Cleaner',
    category: 'home',
    description: 'Compact 130-bar electric pressure washer with variable spray lance, detergent nozzle, and 6-metre hose for car washing, balcony tiles, and driveway deep cleaning.',
    pricePerDay: 350,
    deposit: 1500,
    allowBuy: true,
    buyPrice: 8200,
    bookingMode: 'instant',
    city: 'Chennai',
    address: 'Gandhi Nagar, Adyar',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857057/rental-marketplace/seed/xwfvjp7rxbknmulhnza1.jpg',
      publicId: 'rental-marketplace/seed/xwfvjp7rxbknmulhnza1'
    }
  },
  {
    owner: 'owner',
    title: 'Firefox Road Runner Pro Hybrid Bicycle + Helmet',
    category: 'vehicles',
    description: '21-speed lightweight alloy hybrid bicycle serviced monthly, paired with an adjustable safety helmet and U-lock for morning fitness rides or city commutes.',
    pricePerDay: 280,
    deposit: 1200,
    allowBuy: true,
    buyPrice: 11500,
    bookingMode: 'instant',
    city: 'Jaipur',
    address: 'Gaurav Tower Marg, Malviya Nagar',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857058/rental-marketplace/seed/xvrggde6a6ux0copju9h.jpg',
      publicId: 'rental-marketplace/seed/xvrggde6a6ux0copju9h'
    }
  },
  {
    owner: 'owner-two',
    title: 'GoPro Hero 12 Action Camera & Adventure Mounts',
    category: 'outdoor',
    description: 'Waterproof 5.3K action camera bundle with floating hand grip, chest harness, helmet mount, and two Enduro batteries—ready for Goa, Rishikesh, or Ladakh trips.',
    pricePerDay: 750,
    deposit: 4500,
    allowBuy: true,
    buyPrice: 24500,
    bookingMode: 'approval',
    city: 'Mumbai',
    address: 'Hiranandani Gardens, Powai',
    image: {
      url: 'https://res.cloudinary.com/dmg0a7wv7/image/upload/v1796857059/rental-marketplace/seed/lsusgz02ltskpjdsazou.jpg',
      publicId: 'rental-marketplace/seed/lsusgz02ltskpjdsazou'
    }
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

  await Listing.deleteMany({ title: { $in: legacyDemoTitles } });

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
          images: [image],
          reviewCount: 0,
          averageRating: 0
        }
      },
      { upsert: true, runValidators: true }
    );
  }

  console.log(`Seeded ${accounts.size} verified demo accounts and ${examples.length} approved Indian marketplace listings.`);
  console.log('Demo account passwords are in demo-credentials.json. Keep these accounts local and never use them in production.');
} finally {
  await mongoose.disconnect();
}
