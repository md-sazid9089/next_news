import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { cloudinaryConfig, nearestWidth, signParams, signedUrl, uploadTicket, variantTransformation } from '../../src/lib/cloudinary.ts';

const ENV = { CLOUDINARY_CLOUD_NAME: 'demo-cloud', CLOUDINARY_API_KEY: '123456789012345', CLOUDINARY_API_SECRET: 's'.repeat(27), VERCEL_ENV: 'preview' };

describe('cloudinary', () => {
  it('matches the signature example in Cloudinary\'s documentation', () => {
    const params = { eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: 1315060510 };
    assert.equal(signParams(params, 'abcd'), 'bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('is disabled without complete credentials and namespaces each environment', () => {
    assert.equal(cloudinaryConfig({}), null);
    assert.equal(cloudinaryConfig({ ...ENV, CLOUDINARY_API_SECRET: 'short' }), null);
    assert.equal(cloudinaryConfig(ENV)?.folder, 'tnn/preview');
    assert.equal(cloudinaryConfig({ ...ENV, VERCEL_ENV: 'production' })?.folder, 'tnn/production');
  });

  it('signs a ticket for one server-chosen, private, size-limited image', () => {
    const cfg = cloudinaryConfig(ENV)!;
    const t = uploadTicket(cfg, 1_700_000_000_000);
    assert.match(t.assetId, /^cl-[0-9a-f-]{36}$/);
    assert.equal(t.fields.public_id, `tnn/preview/${t.assetId}`);
    assert.equal(t.fields.type, 'authenticated');
    assert.equal(t.fields.overwrite, 'false');
    assert.equal(t.fields.allowed_formats, 'jpg,png,webp,gif,avif');
    assert.equal(t.fields.transformation, 'c_limit,w_2400,h_2400');
    assert.ok(!JSON.stringify(t).includes(cfg.apiSecret), 'the secret never leaves the server');
    const { signature, ...signed } = t.fields;
    delete (signed as Record<string, string>).api_key;
    assert.equal(signature, signParams(signed, cfg.apiSecret));
    assert.notEqual(signature, signParams({ ...signed, type: 'upload' }, cfg.apiSecret), 'changing a field breaks the signature');
  });

  it('builds signed, optimised delivery URLs from a fixed set of variants', () => {
    const cfg = cloudinaryConfig(ENV)!;
    const url = signedUrl(cfg, 'tnn/preview/cl-x', 42, 'w640');
    const expected = createHash('sha1').update(`c_limit,w_640,q_auto,f_jpg/v42/tnn/preview/cl-x${cfg.apiSecret}`).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').slice(0, 8);
    assert.equal(url, `https://res.cloudinary.com/demo-cloud/image/authenticated/s--${expected}--/c_limit,w_640,q_auto,f_jpg/v42/tnn/preview/cl-x`);
    assert.equal(variantTransformation('og'), 'c_fill,g_auto,w_1200,h_630,q_auto,f_jpg');
    assert.equal(variantTransformation('w640', { width: 800, height: 600, format: 'GIF' }), 'c_limit,w_640,q_auto,f_gif');
    assert.equal(variantTransformation('w640', { width: 800, height: 600, format: 'PNG' }), 'c_limit,w_640,q_auto,f_jpg');
    assert.equal(variantTransformation('w640', { width: 800, height: 600, format: 'WEBP' }), 'c_limit,w_640,q_auto,f_webp');
    assert.equal(variantTransformation('w640', { width: 800, height: 600, format: 'AVIF' }), 'c_limit,w_640,q_auto,f_jpg');
    assert.equal(nearestWidth(500), 640);
    assert.equal(nearestWidth(3840), 1600);
  });

  it('applies the crop before every size and fills the social image around the focal point', () => {
    const edit = { width: 2000, height: 1000, crop: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 }, focal: { x: 0.3, y: 0.5 } };
    assert.equal(variantTransformation('w640', edit), 'c_crop,h_600,w_1000,x_200,y_200/c_limit,w_640,q_auto,f_jpg');
    // Focal point (600, 500) in the master is (400, 300) inside the crop.
    assert.equal(variantTransformation('og', edit), 'c_crop,h_600,w_1000,x_200,y_200/c_fill,g_xy_center,h_630,q_auto,w_1200,x_400,y_300,f_jpg');
    assert.equal(variantTransformation('og', { width: 2000, height: 1000, focal: { x: 0.5, y: 0.25 } }), 'c_fill,g_xy_center,h_630,q_auto,w_1200,x_1000,y_250,f_jpg');
    // A focal point outside the crop is clamped to its edge.
    assert.match(variantTransformation('og', { ...edit, focal: { x: 0.95, y: 0.05 } }), /x_1000,y_0,f_jpg$/);
    const cfg = cloudinaryConfig(ENV)!;
    assert.notEqual(signedUrl(cfg, 'p', 1, 'w640', edit), signedUrl(cfg, 'p', 1, 'w640'));
  });
});
