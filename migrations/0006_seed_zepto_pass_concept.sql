INSERT INTO concept (slug, product_id, title, description, before_image_path, after_image_path, headline_estimate, estimate_assumptions, status) VALUES
('zepto-opt-in-pass-selection',
 (SELECT id FROM product WHERE slug='zepto'),
 'Opt-In Pass Selection Without Confirmshaming',
 'Shows a pass add-on as an unchecked "Add Pass" toggle with a neutral "No thanks" link at checkout, instead of a pre-checked add-on with guilt-based wording. Aims to prevent accidental pass charges and the refund disputes that follow.',
 NULL,
 '/assets/concepts/zepto-opt-in-pass-selection-comparison.png',
 'Prevents about 180,000 accidental pass enrollments per month',
 'Assumes 15 million checkouts per month.
Assumes a 3% accidental opt-in rate under a pre-checked or manipulative pop-up.
Assumes a 40% reduction in unintended charges when explicit opt-in controls are used.
Calculation: 15,000,000 x 3% x 40% = 180,000.
These inputs are assumptions chosen by MockDrop. They are not company data and have not been verified.
The "Current" screen is a generic illustration of a common pattern. It is not a copy of any company''s actual screen, and all prices shown are illustrative.',
 'open');
