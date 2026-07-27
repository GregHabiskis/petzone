import path from 'node:path'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import type { ApplicationSlot } from '../src/blocks/page-blocks'
import { blogPosts } from '../src/lib/blog-data'
import type { Page } from '../src/payload-types'

// Never hardcode credentials in this repo. Provide it at run time:
//   SEED_ADMIN_PASSWORD='...' pnpm dlx tsx --env-file=.env.local scripts/seed-all.ts
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD
if (!ADMIN_PASSWORD) throw new Error('SEED_ADMIN_PASSWORD is required')
if (blogPosts.length !== 20) throw new Error(`Expected 20 blog posts, found ${blogPosts.length}`)

const payload = await getPayload({ config })

type LexicalChild = {
  type: string
  version: number
  [key: string]: unknown
}
type RichText = {
  root: {
    type: 'root'
    format: ''
    indent: 0
    version: 1
    direction: 'ltr'
    children: LexicalChild[]
  }
}

const textNode = (text: string) => ({
  type: 'text',
  format: 0,
  style: '',
  mode: 'normal',
  detail: 0,
  version: 1,
  text,
})

const paragraphNode = (text: string) => ({
  type: 'paragraph',
  format: '',
  indent: 0,
  version: 1,
  direction: 'ltr',
  textFormat: 0,
  textStyle: '',
  children: [textNode(text)],
})

const headingNode = (text: string) => ({
  type: 'heading',
  tag: 'h2',
  format: '',
  indent: 0,
  version: 1,
  direction: 'ltr',
  children: [textNode(text)],
})

function lexicalContent(...paragraphs: string[]): RichText {
  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: paragraphs.map(paragraphNode),
    },
  }
}

function blogContent(title: string, excerpt: string): RichText {
  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [
        headingNode('বিষয়টি সম্পর্কে'),
        paragraphNode(title),
        paragraphNode(excerpt),
        headingNode('সাধারণ পর্যবেক্ষণ'),
        paragraphNode('পোষা প্রাণীর আচরণ, খাবার ও পানি গ্রহণ, ঘুম, মল-মূত্র এবং স্বাভাবিক চলাফেরায় কোনো পরিবর্তন হচ্ছে কি না শান্তভাবে লক্ষ্য করুন। কখন শুরু হয়েছে, কতবার হচ্ছে এবং নতুন খাবার, পরিবেশ বা দৈনন্দিন রুটিনে কোনো পরিবর্তন হয়েছিল কি না লিখে রাখলে ভেটেরিনারিয়ানকে সঠিক তথ্য দেওয়া সহজ হয়। একটি লক্ষণ দেখে নিজে রোগ নির্ণয় করা নিরাপদ নয়।'),
        headingNode('নিরাপদ তাৎক্ষণিক যত্ন'),
        paragraphNode('প্রাণীটিকে শান্ত, পরিষ্কার ও আরামদায়ক জায়গায় রাখুন এবং নিরাপদ হলে স্বাভাবিকভাবে পরিষ্কার পানি পাওয়ার সুযোগ দিন। জোর করে খাবার বা পানি দেবেন না। ভেটেরিনারিয়ানের নির্দেশ ছাড়া মানুষের ওষুধ, অ্যান্টিবায়োটিক, ব্যথার ওষুধ, ঘরোয়া মিশ্রণ বা অন্য প্রাণীর ওষুধ ব্যবহার করবেন না।'),
        headingNode('জরুরি সতর্কতা'),
        paragraphNode('শ্বাস নিতে কষ্ট, অচেতনতা, খিঁচুনি, বিষাক্ত কিছু খাওয়ার সন্দেহ, প্রস্রাব একেবারে বন্ধ, অনিয়ন্ত্রিত রক্তপাত, বারবার বমি বা পাতলা পায়খানা, তীব্র ব্যথা, দ্রুত দুর্বল হয়ে যাওয়া অথবা অবস্থার দ্রুত অবনতি হলে অপেক্ষা না করে নিকটস্থ জরুরি ভেটেরিনারি সেবায় যোগাযোগ করুন।'),
        headingNode('ভেটেরিনারিয়ানের পরামর্শ নিন'),
        paragraphNode('এই লেখা সাধারণ সচেতনতার জন্য; এটি রোগ নির্ণয়, প্রেসক্রিপশন বা ব্যক্তিগত চিকিৎসা পরামর্শ নয়। লক্ষণ স্থায়ী হলে, বারবার হলে বা আপনাকে উদ্বিগ্ন করলে নিবন্ধিত ভেটেরিনারিয়ানের সরাসরি পরীক্ষা ও পরামর্শ নিন।'),
      ],
    },
  }
}

async function ensureMedia(filename: string, alt: string) {
  const existing = await payload.find({
    collection: 'media',
    where: { filename: { equals: filename } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (existing.docs[0]) {
    await payload.update({
      collection: 'media',
      id: existing.docs[0].id,
      data: { alt },
      overrideAccess: true,
    })
    return existing.docs[0].id
  }
  const created = await payload.create({
    collection: 'media',
    data: { alt },
    filePath: path.resolve('public', 'media', filename),
    overrideAccess: true,
  })
  return created.id
}

async function upsertBySlug(collection: 'pages' | 'posts', slug: string, data: Record<string, unknown>) {
  const existing = await payload.find({
    collection,
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (existing.docs[0]) {
    await payload.update({ collection, id: existing.docs[0].id, data: data as never, overrideAccess: true })
    return 'updated' as const
  }
  await payload.create({ collection, data: data as never, overrideAccess: true })
  return 'created' as const
}

await payload.update({
  collection: 'users',
  id: 1,
  data: { password: ADMIN_PASSWORD },
  overrideAccess: true,
})
console.log('Admin password reset')

const [heroMedia, vetMedia] = await Promise.all([
  ensureMedia('hero-image.jpg', 'A cat and dog at Pet Zone Bangladesh'),
  ensureMedia('vet-care-center.jpg', 'Pet Zone Vet Care Center'),
])

let postsCreated = 0
let postsUpdated = 0
for (const post of blogPosts) {
  const result = await upsertBySlug('posts', post.slug, {
    title: post.title,
    slug: post.slug,
    category: post.category,
    excerpt: post.excerpt,
    content: blogContent(post.title, post.excerpt),
    publishedAt: new Date(`${post.publishedAt.replace(' ', 'T')}+06:00`).toISOString(),
    seo: { title: post.title, description: post.excerpt },
    _status: 'published',
  })
  if (result === 'created') postsCreated++
  else postsUpdated++
}
console.log(`Blog posts: ${postsCreated} created, ${postsUpdated} updated`)

const action = (label: string, href: string, style: 'primary' | 'secondary' = 'primary') => ({ label, href, style })
const hero = (eyebrow: string, heading: string, lead: string, actions: ReturnType<typeof action>[] = []) => ({
  eyebrow,
  heading,
  lead: lexicalContent(lead),
  imagePosition: 'right' as const,
  actions,
})
const richText = (...paragraphs: string[]) => ({ blockType: 'richText' as const, width: 'narrow' as const, content: lexicalContent(...paragraphs) })
const applicationSlot = (slot: ApplicationSlot) => ({ blockType: 'applicationSlot' as const, slot })

const pages: Array<{
  title: string
  slug: string
  hero: Record<string, unknown>
  content?: RichText
  layout: NonNullable<Page['layout']>
  seo?: Record<string, unknown>
}> = [
  {
    title: 'Pet Zone Bangladesh',
    slug: 'home',
    hero: { ...hero('PET CARE, MADE EASIER', 'Everything your pet needs in one caring place', 'Explore food, everyday care essentials, trusted brands, and practical guidance for pets across Bangladesh.', [action('Shop now', '/shop'), action('Visit Vet Care', '/vet-care', 'secondary')]), media: heroMedia },
    layout: [
      {
        blockType: 'featureCards',
        eyebrow: 'SHOP BY PET',
        heading: 'Find the right essentials for every companion',
        cards: [
          { icon: 'paw', title: 'Cats', content: lexicalContent('Food, litter, toys, grooming, and everyday cat care.'), href: '/shop?pet=Cat' },
          { icon: 'paw', title: 'Dogs', content: lexicalContent('Nutrition, treats, walking gear, grooming, and dog care.'), href: '/shop?pet=Dog' },
          { icon: 'paw', title: 'Birds', content: lexicalContent('Feed and practical supplies for companion birds.'), href: '/shop?pet=Bird' },
          { icon: 'paw', title: 'Rabbits', content: lexicalContent('Food and daily-care essentials for rabbits.'), href: '/shop?pet=Rabbit' },
          { icon: 'paw', title: 'Fish', content: lexicalContent('Food and aquarium essentials for healthy routines.'), href: '/shop?pet=Fish' },
        ],
      },
      {
        blockType: 'featureCards',
        eyebrow: 'SHOP BY NEED',
        heading: 'Support the routines that keep pets thriving',
        cards: [
          { icon: 'heart', title: 'Daily nutrition', content: lexicalContent('Explore food suited to your pet and routine.'), href: '/shop' },
          { icon: 'shield', title: 'Everyday care', content: lexicalContent('Grooming, hygiene, and practical home-care supplies.'), href: '/shop' },
          { icon: 'paw', title: 'Play and enrichment', content: lexicalContent('Toys and accessories for active, engaging days.'), href: '/shop' },
          { icon: 'delivery', title: 'Home essentials', content: lexicalContent('Beds, bowls, carriers, litter, and more.'), href: '/shop' },
          { icon: 'vet', title: 'Vet care', content: lexicalContent('Learn about the Pet Zone Vet Care Center.'), href: '/vet-care' },
        ],
      },
      { blockType: 'productArchive', eyebrow: 'CUSTOMER FAVOURITES', heading: 'Featured products', source: 'featured', limit: 8 },
      {
        blockType: 'mediaText',
        eyebrow: 'PET ZONE VET CARE CENTER',
        heading: 'Practical support for your pet care journey',
        content: lexicalContent('Meet our care team, review available services, and request an appointment through the Vet Care page.'),
        media: vetMedia,
        mediaPosition: 'right',
        actions: [action('Explore Vet Care', '/vet-care')],
      },
      { blockType: 'postArchive', eyebrow: 'CARE GUIDE', heading: 'Latest pet care articles', source: 'latest', limit: 3 },
    ],
    seo: { title: 'Pet Zone Bangladesh | Pet Food, Care and Accessories', description: 'Shop pet food, care essentials, accessories, and explore practical pet care guidance in Bangladesh.' },
  },
  {
    title: 'About Us',
    slug: 'about',
    hero: hero('ABOUT PET ZONE', 'A dependable partner for everyday pet care', 'Pet Zone Bangladesh brings products, practical information, and care services together for pet families.'),
    layout: [richText('We help pet parents discover quality food, accessories, hygiene essentials, and useful care information in one place.', 'Our goal is to make responsible pet care clearer and more convenient while encouraging customers to seek qualified veterinary help for health concerns.')],
  },
  {
    title: 'Vet Care Center',
    slug: 'vet-care',
    hero: { ...hero('PET ZONE VET CARE CENTER', 'Care starts with listening', 'Learn about the center and send an appointment request for your pet.'), media: vetMedia },
    layout: [
      { blockType: 'mediaText', eyebrow: 'VISIT THE CENTER', heading: 'A calm place to discuss your pet’s needs', content: lexicalContent('Share your concerns and relevant history with the care team. Appointment requests are reviewed before a schedule is confirmed.'), media: vetMedia, mediaPosition: 'left' },
      { blockType: 'notice', tone: 'warning', content: lexicalContent('If your pet has severe breathing difficulty, uncontrolled bleeding, seizures, collapse, suspected poisoning, or another urgent condition, contact an emergency veterinary service immediately rather than waiting for an online response.') },
      applicationSlot('vetAppointment'),
    ],
  },
  {
    title: 'Return & Refund Policy',
    slug: 'return-and-refund-policy',
    hero: hero('CUSTOMER CARE', 'Return & Refund Policy', 'Read the conditions and process for requesting a return, exchange, or refund.'),
    layout: [richText('Contact Pet Zone promptly after delivery if an eligible item arrives damaged, incorrect, or otherwise needs review. Keep the item unused, with its original packaging, labels, and proof of purchase.', 'Eligibility depends on the item’s condition and category. Perishable, opened hygiene-sensitive, and other non-returnable goods cannot be accepted unless they were delivered damaged or incorrect. Approved refunds are returned through an available method after inspection.', 'This policy does not limit rights that apply under Bangladesh law. Contact customer support before sending any item back so the return can be identified and reviewed.')],
  },
  {
    title: 'Terms & Conditions',
    slug: 'terms-and-conditions',
    hero: hero('LEGAL', 'Terms & Conditions', 'These terms describe the rules for using Pet Zone Bangladesh.'),
    layout: [richText('Use this website lawfully and provide accurate information when creating an account or placing an order. Product availability and order acceptance remain subject to confirmation.', 'Website content is general information and does not replace professional veterinary advice. Product details should be reviewed before use, especially where a pet has a known health condition.', 'Pet Zone may update these terms when services or legal requirements change. The version published on this page applies from its publication date.')],
  },
  {
    title: 'Privacy Policy',
    slug: 'privacy-policy',
    hero: hero('PRIVACY', 'Privacy Policy', 'Learn how Pet Zone handles information used to provide the website and customer services.'),
    layout: [richText('Pet Zone uses information you provide to operate accounts, process authenticated orders, respond to requests, and support site security. We limit collection to information relevant to those purposes.', 'We may use necessary service providers to operate the website, database, storage, and planned communications. Analytics technologies load only after affirmative consent.', 'You may contact Pet Zone about your personal information. Some records may need to be retained for security, legal, accounting, or dispute-resolution purposes.')],
  },
  {
    title: 'Offer Zone',
    slug: 'offer-zone',
    hero: hero('OFFER ZONE', 'Current savings for pet families', 'Browse active product offers while stocks and promotional conditions apply.', [action('Browse all products', '/shop')]),
    layout: [{ blockType: 'productArchive', eyebrow: 'CURRENT OFFERS', heading: 'Products on offer', source: 'offers', limit: 12 }],
  },
  {
    title: 'Shop',
    slug: 'shop',
    hero: hero('SHOP', 'Find food, care, and everyday pet essentials', 'Search and filter the live catalog by pet, brand, and your current needs.'),
    layout: [applicationSlot('shopCatalog')],
  },
  {
    title: 'Brands',
    slug: 'brands',
    hero: hero('SHOP BY BRAND', 'Explore brands available at Pet Zone', 'Choose a brand to view its available products in the shop.'),
    layout: [applicationSlot('brandDirectory')],
  },
  {
    title: 'পোষা প্রাণীর যত্ন',
    slug: 'blog',
    hero: hero('কেয়ার গাইড', 'পোষা প্রাণীর যত্ন ও সচেতনতা', 'সাধারণ যত্ন, নিরাপদ পর্যবেক্ষণ এবং কখন ভেটেরিনারিয়ানের সাহায্য নিতে হবে—এসব বিষয়ে তথ্যভিত্তিক লেখা পড়ুন।'),
    layout: [applicationSlot('blogArchive')],
  },
  {
    title: 'Your Cart',
    slug: 'cart',
    hero: hero('YOUR CART', 'Review your selected items', 'Check products and quantities before continuing.'),
    layout: [applicationSlot('cart')],
  },
  {
    title: 'Checkout',
    slug: 'checkout',
    hero: hero('CHECKOUT', 'Complete your order', 'Review the required details and continue through the secure checkout flow.'),
    layout: [applicationSlot('checkout')],
  },
  {
    title: 'My Account',
    slug: 'account',
    hero: hero('MY ACCOUNT', 'Your Pet Zone account', 'Access the customer tools available for your signed-in account.'),
    layout: [applicationSlot('account')],
    seo: { noIndex: true },
  },
  {
    title: 'Your Orders',
    slug: 'orders',
    hero: hero('YOUR ORDERS', 'Order history', 'Review orders associated with your signed-in account.'),
    layout: [applicationSlot('orderHistory')],
    seo: { noIndex: true },
  },
  {
    title: 'Track Your Order',
    slug: 'track-order',
    hero: hero('TRACK YOUR ORDER', 'Check your order status', 'Sign in to view tracking information for your own orders.'),
    layout: [applicationSlot('orderTracking')],
    seo: { noIndex: true },
  },
  {
    title: 'Create an Account',
    slug: 'register',
    hero: hero('CUSTOMER REGISTRATION', 'Create your Pet Zone account', 'Register to use authenticated shopping and account features.'),
    layout: [applicationSlot('registration')],
    seo: { noIndex: true },
  },
]

let pagesCreated = 0
let pagesUpdated = 0
for (const page of pages) {
  const result = await upsertBySlug('pages', page.slug, {
    ...page,
    heroImage: null,
    content: page.content ?? null,
    seo: {
      title: typeof page.seo?.title === 'string' ? page.seo.title : page.title,
      description: typeof page.seo?.description === 'string' ? page.seo.description : null,
      image: null,
      canonical: null,
      noIndex: page.seo?.noIndex === true,
    },
    _status: 'published',
  })
  if (result === 'created') pagesCreated++
  else pagesUpdated++
}
console.log(`Pages: ${pagesCreated} created, ${pagesUpdated} updated`)

await payload.updateGlobal({
  slug: 'site-settings',
  data: {
    footerSettings: {
      tagline: 'Food, everyday essentials, practical guidance, and caring support for pets across Bangladesh.',
      columns: [
        {
          heading: 'Shop',
          links: [
            { label: 'All Products', url: '/shop' },
            { label: 'Brands', url: '/brands' },
            { label: 'Offer Zone', url: '/offer-zone' },
          ],
        },
        {
          heading: 'Pet Care',
          links: [
            { label: 'Vet Care Center', url: '/vet-care' },
            { label: 'Care Guide', url: '/blog' },
            { label: 'About Pet Zone', url: '/about' },
          ],
        },
        {
          heading: 'Customer Help',
          links: [
            { label: 'My Account', url: '/account' },
            { label: 'Your Orders', url: '/orders' },
            { label: 'Track Order', url: '/track-order' },
            { label: 'Return & Refund Policy', url: '/return-and-refund-policy' },
          ],
        },
        {
          heading: 'Legal',
          links: [
            { label: 'Terms & Conditions', url: '/terms-and-conditions' },
            { label: 'Privacy Policy', url: '/privacy-policy' },
          ],
        },
      ],
      copyright: '© Pet Zone Bangladesh. All rights reserved.',
    },
    uiCopy: {
      goToTopLabel: 'Go to top',
      whatsappLabel: 'Chat with Pet Zone on WhatsApp',
      analyticsAcceptLabel: 'Accept analytics',
      analyticsDeclineLabel: 'Decline analytics',
    },
  } as never,
  overrideAccess: true,
})
console.log('Site Settings footer and allowed UI copy updated')
console.log('All done.')
process.exit(0)
