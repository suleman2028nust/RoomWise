import { DesignConcept } from '@/types/roomwise';

export const DESIGN_CONCEPTS: DesignConcept[] = [
  {
    id: 'concept-warm-minimalist',
    name: 'Warm Minimalist',
    tagline: 'Quiet luxury, generous negative space & natural oak textures.',
    description:
      'Rooted in clean geometric lines softened by tactile linen, matte travertine, and sun-bleached white oak. Prioritises clear sightlines and deliberate circulation.',
    style: 'Warm Minimalist',
    idealFor: 'Master Bedroom, Primary Living Suite',
    palette: [
      { name: 'Warm Ivory', hex: '#F2EBDD' },
      { name: 'Oatmeal', hex: '#D6CFC4' },
      { name: 'Terracotta Accent', hex: '#B5744C' },
      { name: 'Muted Olive', hex: '#596034' },
    ],
    keyMaterials: ['White Oak', 'Brushed Linen', 'Travertine Stone', 'Bouclé'],
    suggestedItems: ['Queen Bed', '3-Door Wardrobe', 'Bedside Nightstand', 'Woven Floor Rug 2×3m'],
    imageUrl:
      'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=1200',
  },
  {
    id: 'concept-japandi-zen',
    name: 'Japandi Sanctuary',
    tagline: 'Harmonious fusion of Scandinavian functionality and Japanese wabi-sabi.',
    description:
      'Low-slung silhouettes, unvarnished cedar, ceramic textures, and neutral earth tones create an introspective haven designed to reduce sensory clutter.',
    style: 'Japandi',
    idealFor: 'Bedroom, Meditation Room, Studio',
    palette: [
      { name: 'Wabi Sand', hex: '#ECE6DA' },
      { name: 'Charcoal Wash', hex: '#2B2927' },
      { name: 'Earthy Clay', hex: '#C28460' },
      { name: 'Shoji Pine', hex: '#8C9469' },
    ],
    keyMaterials: ['Blackened Ash', 'Paper Cord', 'Hemp Textile', 'Raw Ceramic'],
    suggestedItems: ['Queen Bed', 'Accent Armchair', 'Potted Monstera Plant', 'Writing Desk'],
    imageUrl:
      'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=1200',
  },
  {
    id: 'concept-modern-contemporary',
    name: 'Modern Contemporary',
    tagline: 'Crisp architectural contours with rich espresso and brushed metal contrasts.',
    description:
      'Bold graphic contrasts balanced by subtle ambient lighting and tailored upholstery. Emphasizes structured organization and focal statement pieces.',
    style: 'Modern Contemporary',
    idealFor: 'Living Room, Executive Study',
    palette: [
      { name: 'Pure Chalk', hex: '#FAF8F5' },
      { name: 'Deep Espresso', hex: '#1F1B18' },
      { name: 'Burnt Ochre', hex: '#A35D39' },
      { name: 'Smoked Sage', hex: '#636A4F' },
    ],
    keyMaterials: ['Walnut', 'Cast Iron', 'Brushed Brass', 'Full-Grain Leather'],
    suggestedItems: ['Dresser with Mirror', 'Accent Armchair', 'Floor Lamp', 'Tall Bookshelf'],
    imageUrl:
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=1200',
  },
  {
    id: 'concept-natural-scandi',
    name: 'Natural Scandinavian',
    tagline: 'Light-drenched spaces, blonde birch timbers and airy plant accents.',
    description:
      'Maximises reflected ambient daylight with pale whitewashed woods, light-diffusing textiles, and pops of botanical greenery that bring outdoor calmness inside.',
    style: 'Natural Scandinavian',
    idealFor: 'Open-Plan Living, Bedroom, Kids Room',
    palette: [
      { name: 'Nordic Frost', hex: '#F7F6F2' },
      { name: 'Blonde Birch', hex: '#DFD5C6' },
      { name: 'Autumn Leaf', hex: '#C7794D' },
      { name: 'Forest Moss', hex: '#4B5738' },
    ],
    keyMaterials: ['Blonde Birch', 'Organic Cotton', 'Rattan Weave', 'Matte Porcelain'],
    suggestedItems: ['Queen Bed', 'End-of-Bed Bench', 'Woven Floor Rug 2×3m', 'Floor Lamp'],
    imageUrl:
      'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=1200',
  },
  {
    id: 'concept-industrial-loft',
    name: 'Industrial Loft',
    tagline: 'Exposed structural honesty, reclaimed wood, and blackened steel geometry.',
    description:
      'Celebrates industrial craft with sturdy steel frameworks, weathered vintage woods, exposed masonry warmth, and amber mood lighting.',
    style: 'Industrial Loft',
    idealFor: 'Studio Apartment, Creative Office',
    palette: [
      { name: 'Cement Grey', hex: '#E2DFD8' },
      { name: 'Cast Steel', hex: '#1C1B19' },
      { name: 'Rust Patina', hex: '#9E5336' },
      { name: 'Olive Drab', hex: '#525B3D' },
    ],
    keyMaterials: ['Reclaimed Teak', 'Blackened Steel', 'Aged Saddle Leather', 'Smoked Glass'],
    suggestedItems: ['Writing Desk', 'Desk Chair', 'Tall Bookshelf', 'Floor Lamp'],
    imageUrl:
      'https://images.unsplash.com/photo-1505691938895-1758d7feb511?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=1200',
  },
  {
    id: 'concept-mid-century-modern',
    name: 'Mid-Century Modern',
    tagline: 'Organic curves, tapered teak legs, and optimistic retro warmth.',
    description:
      'Timeless 1950s architectural poise where form follows function. Sculptural seating, geometric rugs, and warm walnut finishes evoke authentic residential craftsmanship.',
    style: 'Mid-Century Modern',
    idealFor: 'Living Room, Reading Lounge, Master Suite',
    palette: [
      { name: 'Parchment', hex: '#F0EBE1' },
      { name: 'Rich Walnut', hex: '#5C3E29' },
      { name: 'Sienna Orange', hex: '#BA663E' },
      { name: 'Avocado Green', hex: '#5B6640' },
    ],
    keyMaterials: ['Oiled Teak', 'Tweed Wool', 'Brass Hardware', 'Molded Plywood'],
    suggestedItems: ['Accent Armchair', 'Dresser with Mirror', 'Woven Floor Rug 2×3m', 'Floor Lamp'],
    imageUrl:
      'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=1200',
  },
];
