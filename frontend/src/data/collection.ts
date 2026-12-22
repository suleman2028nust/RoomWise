import type { CatalogItem } from '@/types/roomwise';

// Footprint for the floor plan. The studio and previews use the detailed mesh.
function item(id: string, name: string, category: CatalogItem['category'], price: number,
  defaultColor: string, width: number, depth: number, height: number): CatalogItem {
  return {
    id, name, category, price, defaultColor, dimensions: { width, depth, height },
    boxes: [{ bx: 0, by: height / 2, bz: 0, bw: width, bd: depth, bh: height,
      material: category === 'seating' || category === 'bed' ? 'fabric' : 'wood' }],
  };
}

export const collection = [
  item('sofa-loveseat', 'Sage Loveseat Sofa', 'seating', 72000, '#80917A', 1.58, .86, .85),
  item('sofa-channel', 'Channel Back Sofa', 'seating', 135000, '#AC674B', 2.3, .91, .84),
  item('sofa-daybed', 'Bolster Daybed Sofa', 'seating', 96000, '#C2A17C', 2, .89, .68),
  item('sofa-armless', 'Armless Modular Sofa', 'seating', 110000, '#808D99', 2.15, .93, .82),
  item('round-pouf', 'Bouclé Round Pouf', 'seating', 14500, '#DDCBAC', .63, .63, .42),
  item('piano-bench', 'Walnut Piano Bench', 'seating', 23500, '#503F38', .96, .39, .51),
  item('cafe-stool', 'Oak Café Stool', 'seating', 9500, '#BC9061', .4, .4, .48),
  item('bed-canopy', 'Four Poster Canopy Bed', 'bed', 158000, '#72503D', 1.85, 2.2, 2.12),
  item('bed-platform', 'Low Platform Bed', 'bed', 76000, '#B99268', 1.9, 2.25, .62),
  item('bed-bunk', 'Twin Bunk Bed', 'bed', 132000, '#A8774C', 1.12, 2.1, 1.78),
  item('bed-fluted', 'Fluted Velvet Bed', 'bed', 124000, '#69796E', 1.8, 2.16, 1.18),
  item('bistro-table', 'Round Bistro Table', 'table', 33500, '#85553C', .86, .86, .75),
  item('nesting-tables', 'Nesting Coffee Tables', 'table', 38000, '#BD9269', 1.2, .72, .44),
  item('waterfall-desk', 'Waterfall Writing Desk', 'table', 56500, '#B08158', 1.35, .66, .76),
  item('drum-table', 'Fluted Drum Side Table', 'table', 22000, '#915C43', .46, .46, .52),
  item('cube-shelf', 'Nine Cube Bookcase', 'storage', 42500, '#B88257', 1.25, .35, 1.25),
  item('shoe-rack', 'Open Shoe Rack', 'storage', 12800, '#AC865B', .91, .33, .58),
  item('coat-tree', 'Branch Coat Stand', 'storage', 14900, '#805035', .52, .52, 1.76),
  item('record-console', 'Vinyl Record Console', 'storage', 56000, '#905A38', 1.5, .44, .66),
  item('linen-chest', 'Cedar Blanket Chest', 'storage', 30000, '#A06844', 1.1, .5, .49),
  item('kitchen-rack', 'Baker’s Kitchen Rack', 'kitchen', 41800, '#977153', .95, .47, 1.7),
  item('kitchen-block', 'Butcher Block Island', 'kitchen', 68500, '#BB935F', 1.24, .72, .91),
  item('kitchen-wine', 'Wine Bottle Rack', 'kitchen', 24200, '#84523C', .74, .37, .85),
  item('bath-ladder', 'Leaning Towel Ladder', 'bath', 11800, '#976B49', .56, .4, 1.65),
  item('bath-stool', 'Teak Shower Bench', 'bath', 17900, '#AD7546', .66, .36, .46),
  item('bath-shelf', 'Bamboo Bath Shelves', 'bath', 21000, '#CAA774', .5, .39, 1.1),
  item('lamp-mushroom', 'Mushroom Table Lamp', 'lighting', 12500, '#BC6245', .39, .39, .42),
  item('lamp-globe', 'Opal Globe Floor Lamp', 'lighting', 25500, '#B18D54', .38, .38, 1.54),
  item('lamp-stack', 'Stacked Stone Lamp', 'lighting', 16500, '#83958A', .4, .4, .65),
  item('slat-divider', 'Slatted Room Divider', 'decor', 35500, '#92613F', 1.5, .36, 1.83),
  item('plant-stand', 'Pedestal Succulent Planter', 'decor', 10400, '#B4684C', .45, .45, .82),
  item('ring-sculpture', 'Ceramic Ring Sculpture', 'decor', 13500, '#D5B592', .49, .25, .66),
];
