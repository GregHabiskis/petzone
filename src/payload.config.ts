import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor, ChecklistFeature, AlignFeature, IndentFeature, SubscriptFeature, SuperscriptFeature, FixedToolbarFeature, InlineToolbarFeature, EXPERIMENTAL_TableFeature } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import nextEnv from '@next/env'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { Customers, Users } from './collections/Users'
import { Media } from './collections/Media'
import { Products } from './collections/Products'
import { Brands, Categories } from './collections/Taxonomies'
import { Pages, Posts } from './collections/Content'
import { Orders, OrderEvents, Appointments } from './collections/Commerce'
import { SiteSettings } from './globals/SiteSettings'
import { Shipping } from './globals/Shipping'
import { Coupons } from './collections/Coupons'
import { Reviews } from './collections/Reviews'
import { PopupMedia } from './collections/PopupMedia'
import { Popups } from './collections/Popups'
import { Notifications } from './collections/Notifications'
import { siteOrigins } from './lib/site-origins'
import { logPayloadDiagnostic } from './lib/payload-diagnostics'
import { createTitanEmailAdapter } from './lib/titan-email'
import { NOTIFICATION_QUEUE, notificationTasks } from './lib/notification-job'
import { isStaff } from './collections/Users'

nextEnv.loadEnvConfig(process.cwd())

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)
function requiredEnvironmentVariable(name: 'DATABASE_URI' | 'PAYLOAD_SECRET'): string {
  const value = process.env[name]
  if (value) return value

  const error = new Error(`${name} is required`)
  logPayloadDiagnostic({ event: 'payload-configuration-invalid', operation: 'payload-config', field: name }, error)
  throw error
}

const databaseURI = requiredEnvironmentVariable('DATABASE_URI')
const payloadSecret = requiredEnvironmentVariable('PAYLOAD_SECRET')
const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? ''
const s3AccessKey = process.env.SUPABASE_S3_ACCESS_KEY_ID
const s3SecretKey = process.env.SUPABASE_S3_SECRET_ACCESS_KEY
const siteURL = process.env.NEXT_PUBLIC_SITE_URL

export default buildConfig({
  serverURL: siteURL,
  // Allow both localhost and 127.0.0.1 when SITE_URL is either (see siteOrigins).
  csrf: siteOrigins(siteURL),
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    dependencies: {
      '@payloadcms/storage-s3/client#S3ClientUploadHandler': {
        type: 'function',
        path: '@payloadcms/storage-s3/client#S3ClientUploadHandler',
      },
    },
  },
  collections: [Users, Customers, Media, PopupMedia, Brands, Categories, Products, Pages, Posts, Coupons, Orders, OrderEvents, Appointments, Reviews, Popups, Notifications],
  globals: [SiteSettings, Shipping],
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [
      ...defaultFeatures,
      FixedToolbarFeature(),
      InlineToolbarFeature(),
      AlignFeature(),
      IndentFeature(),
      EXPERIMENTAL_TableFeature(),
      ChecklistFeature(),
      SubscriptFeature(),
      SuperscriptFeature(),
    ],
  }),
  secret: payloadSecret,
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    // Keep the pool tiny for the shared Supabase session pooler; it caps
    // clients (EMAXCONNSESSION at pool_size: 15) under concurrent SSR.
    pool: {
      connectionString: databaseURI,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 15_000,
    },
    push: false,
  }),
  email: createTitanEmailAdapter(),
  jobs: {
    tasks: notificationTasks,
    autoRun: [{ cron: '* * * * *', queue: NOTIFICATION_QUEUE, limit: 10, silent: { info: true, error: false } }],
    access: {
      cancel: isStaff,
      queue: isStaff,
      run: isStaff,
    },
  },
  sharp: sharp as unknown as NonNullable<import('payload').Config['sharp']>,
  plugins: [
    s3Storage({
      alwaysInsertFields: true,
      enabled: Boolean(s3AccessKey && s3SecretKey),
      bucket,
      collections: { media: { prefix: 'media' }, 'popup-media': { prefix: 'popup-media' } },
      config: {
        endpoint: process.env.SUPABASE_S3_ENDPOINT,
        region: process.env.SUPABASE_S3_REGION,
        forcePathStyle: true,
        credentials: s3AccessKey && s3SecretKey ? { accessKeyId: s3AccessKey, secretAccessKey: s3SecretKey } : undefined,
      },
    }),
  ],
})
