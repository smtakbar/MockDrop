-- Seed concepts. Images are single Current vs Concept comparison images,
-- stored in after_image_path; before_image_path stays NULL for these.
INSERT INTO concept (slug, product_id, title, description, before_image_path, after_image_path, headline_estimate, estimate_assumptions, status) VALUES
('blinkit-bag-option',
 (SELECT id FROM product WHERE slug='blinkit'),
 'Add a "Need a bag?" option at checkout',
 'Blinkit''s checkout already asks about the doorbell. A "Need a bag?" toggle next to it would let customers skip a bag they do not need, which cuts bag costs and plastic waste.',
 NULL,
 '/assets/concepts/blinkit-bag-option-comparison.png',
 'One fewer bag packed for every order that opts out',
 'Assumes each order is currently packed in one bag. Not verified.
Bags avoided = orders that opt out x 1. This is arithmetic only.
No rupee or plastic-weight figure is claimed, because bag cost and weight are not known from a verified source.
The share of customers who would opt out is unknown. Votes on this site do not measure it.',
 'open'),
('instamart-upfront-cart-breakdown',
 (SELECT id FROM product WHERE slug='swiggy-instamart'),
 'Upfront All-Inclusive Cart Fee Breakdown',
 'Displays an expanded, itemized summary of handling fees, surge charges, and GST directly above the primary checkout button, before payment selection. Reduces last-second sticker shock at the payment step and support disputes over unexpected charges.',
 NULL,
 '/assets/concepts/instamart-upfront-cart-breakdown-comparison.png',
 'Prevents about 240,000 abandoned checkouts per month',
 'Assumes 20 million cart-to-payment transitions per month.
Assumes a 12% baseline drop-off triggered by unexpected fees at the final step.
Assumes a 10% relative recovery from upfront price transparency.
Calculation: 20,000,000 x 12% x 10% = 240,000.
These inputs are assumptions chosen by MockDrop. They are not company data and have not been verified.
Fee amounts shown in the image are illustrative, not real Instamart charges.',
 'open');
