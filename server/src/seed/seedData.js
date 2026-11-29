import bcrypt from 'bcrypt';
import { Product } from '../models/Product.js';
import { Rider } from '../models/Rider.js';
import { User } from '../models/User.js';

const DEFAULT_SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'SkyppyDemo@123';

export const SEED_PRODUCTS = [
  {
    name: 'Herb-Grilled Chicken Bowl',
    description: 'Warm quinoa, roasted vegetables, grilled chicken breast, and lemon-herb dressing.',
    category: 'FOOD',
    price: 12.5,
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Artisan Margherita Sourdough Pizza',
    description: 'Stone-baked sourdough crust topped with San Marzano tomatoes, mozzarella, and fresh basil.',
    category: 'FOOD',
    price: 14.0,
    image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Spiced Lentil & Spinach Soup',
    description: 'Slow-simmered red lentils with baby spinach, cumin, and toasted sourdough.',
    category: 'FOOD',
    price: 8.75,
    image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Matcha Oat Recovery Smoothie',
    description: 'Ceremonial matcha blended with oat milk, banana, chia seeds, and almond butter.',
    category: 'FOOD',
    price: 6.5,
    image: 'https://images.unsplash.com/photo-1505252585461-04db1eb84625?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Paracetamol 500mg (16 Tablets)',
    description: 'Fast-acting pain and fever relief tablets for headache, muscle ache, and mild fever.',
    category: 'MEDICINE',
    price: 4.99,
    image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Electrolyte Hydration Sachets (10 Pack)',
    description: 'Oral rehydration salts with balanced sodium, potassium, and zinc for rapid recovery.',
    category: 'MEDICINE',
    price: 9.25,
    image: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Antiseptic First-Aid Dressing Kit',
    description: 'Sterile adhesive bandages, antiseptic wipes, and breathable gauze pads.',
    category: 'MEDICINE',
    price: 11.5,
    image: 'https://images.unsplash.com/photo-1603398938378-e54eab446dde?auto=format&fit=crop&w=600&q=80',
    availability: true
  },
  {
    name: 'Vitamin C + Zinc Immunity Lozenges',
    description: 'Honey-lemon soothing lozenges formulated for throat comfort and daily immune support.',
    category: 'MEDICINE',
    price: 7.4,
    image: 'https://images.unsplash.com/photo-1550572017-edd951b55104?auto=format&fit=crop&w=600&q=80',
    availability: true
  }
];

export async function seedDatabase() {
  const hashedPassword = await bcrypt.hash(DEFAULT_SEED_PASSWORD, 10);

  const demoUsers = [
    {
      name: 'Skyppy Admin',
      email: 'admin@skyppytrack.com',
      role: 'ADMIN',
      phone: '+15550100001'
    },
    {
      name: 'Aarav Rider',
      email: 'rider1@skyppytrack.com',
      role: 'RIDER',
      phone: '+15550100002',
      location: { lat: 12.9716, lng: 77.5946 }
    },
    {
      name: 'Maya Rider',
      email: 'rider2@skyppytrack.com',
      role: 'RIDER',
      phone: '+15550100003',
      location: { lat: 12.9352, lng: 77.6245 }
    },
    {
      name: 'Yeshwanth Customer',
      email: 'customer@skyppytrack.com',
      role: 'CUSTOMER',
      phone: '+15550100004'
    }
  ];

  const createdUsers = [];
  for (const spec of demoUsers) {
    let user = await User.findOne({ email: spec.email });
    if (!user) {
      user = await User.create({
        name: spec.name,
        email: spec.email,
        hashedPassword,
        role: spec.role,
        phone: spec.phone
      });
    }
    createdUsers.push(user);

    if (spec.role === 'RIDER') {
      const existingRider = await Rider.findOne({ user: user._id });
      if (!existingRider) {
        await Rider.create({
          user: user._id,
          availability: true,
          currentLocation: spec.location,
          assignedOrders: [],
          lastLocationUpdate: new Date()
        });
      }
    }
  }

  let productsInserted = 0;
  for (const item of SEED_PRODUCTS) {
    const existing = await Product.findOne({ name: item.name });
    if (!existing) {
      await Product.create(item);
      productsInserted += 1;
    }
  }

  return {
    usersCount: createdUsers.length,
    productsInserted,
    totalProducts: await Product.countDocuments()
  };
}
