import type {
  Era,
  PersonalityArchetype,
  ScenarioType,
} from '../../types/case';

export interface EraPack {
  id: Era;
  label: string;
  yearRange: [number, number];
  commsNoun: string;
  commsEvidenceName: string;
  commsShortDesc: string;
  recordMedium: string;
  photoMedium: string;
  currency: string;
  amounts: string[];
  weatherPool: string[];
  transitNote: string;
}

export const ERA_PACKS: Record<Era, EraPack> = {
  '1920s': {
    id: '1920s',
    label: '1920s',
    yearRange: [1922, 1929],
    commsNoun: 'Western Union telegram',
    commsEvidenceName: 'Torn Telegram Slip',
    commsShortDesc: 'A creased telegram stub stamped at the local telegraph desk.',
    recordMedium: 'fountain-pen ledger',
    photoMedium: 'sepia glass-plate photograph',
    currency: '$',
    amounts: ['$4,500', '$12,000', '$18,500', '$26,000'],
    weatherPool: ['Driving autumn rain', 'Thick harbor fog', 'Frost-rimmed gale', 'Heavy midnight squall'],
    transitNote: 'motorcar',
  },
  '1940s': {
    id: '1940s',
    label: '1940s',
    yearRange: [1941, 1949],
    commsNoun: 'switchboard call slip',
    commsEvidenceName: 'Switchboard Call Log',
    commsShortDesc: 'Pencil-marked operator slip listing internal extension calls.',
    recordMedium: 'carbon-copy typed memo',
    photoMedium: 'monochrome 35mm print',
    currency: '$',
    amounts: ['$8,200', '$19,000', '$34,000', '$52,000'],
    weatherPool: ['Relentless coastal rain', 'Low coal-smoke fog', 'Cold thunderclap storm', 'Sleet across the blinds'],
    transitNote: 'sedan',
  },
  '1970s': {
    id: '1970s',
    label: '1970s',
    yearRange: [1971, 1979],
    commsNoun: 'answering-machine cassette',
    commsEvidenceName: 'Micro-Cassette Message',
    commsShortDesc: 'A magnetic tape reel marked with a frantic late-evening voice memo.',
    recordMedium: 'dot-matrix printout',
    photoMedium: 'Polaroid instant snapshot',
    currency: '$',
    amounts: ['$42,000', '$85,000', '$140,000', '$210,000'],
    weatherPool: ['Persistent drizzle', 'Amber streetlamp mist', 'Rolling ridge fog', 'Late October downpour'],
    transitNote: 'coupe',
  },
  modern: {
    id: 'modern',
    label: 'Modern Day',
    yearRange: [2021, 2026],
    commsNoun: 'encrypted chat export',
    commsEvidenceName: 'Recovered Message Log',
    commsShortDesc: 'Deleted messaging fragments recovered from a secondary device backup.',
    recordMedium: 'PDF audit export',
    photoMedium: 'timestamped phone photograph',
    currency: '$',
    amounts: ['$185,000', '$420,000', '$890,000', '$1.4M'],
    weatherPool: ['Wind-driven city rain', 'Low overcast mist', 'Cold electrical storm', 'Dense midnight fog'],
    transitNote: 'rideshare sedan',
  },
};

export interface RoomTemplate {
  key: string;
  name: string;
  category: string;
  atmosphere: string;
  imageUrl: string;
  objects: Array<{
    name: string;
    shortDesc: string;
    detailedDesc: string;
    isHiddenSpot?: boolean;
  }>;
}

export interface VenueTemplate {
  scenario: ScenarioType;
  scenarioLabel: string;
  titlePatterns: string[];
  venueNames: string[];
  settingDescription: string;
  heroImageUrl: string;
  rooms: RoomTemplate[];
}

export const VENUE_TEMPLATES: VenueTemplate[] = [
  {
    scenario: 'mansion',
    scenarioLabel: 'Mansion Murder',
    titlePatterns: ['The {last} Study', 'Ashes at {venue}', 'Midnight in the {last} Wing'],
    venueNames: ['Ashford Manor', 'Blackwood House', 'Alder Hall', 'Halcyon Residence'],
    settingDescription: 'A sprawling ancestral townhouse sealed by storm weather, narrow servant corridors, and long-buried family resentments.',
    heroImageUrl: './images/scene-mansion.jpg',
    rooms: [
      {
        key: 'study',
        name: 'Oak Library & Study',
        category: 'Crime Scene',
        atmosphere: 'Mahogany shelves absorb the amber lamplight. Rain streaks the leaded panes overlooking the south drive.',
        imageUrl: './images/scene-mansion.jpg',
        objects: [
          { name: 'Writing Desk', shortDesc: 'Heavy walnut desk dusted with ink blotters and brass clips.', detailedDesc: 'The center drawer sits half-pulled. A dried ring of condensation stains the leather blotter near an overturned pen.' },
          { name: 'Fireplace Hearth', shortDesc: 'Cold ash and half-charred paper curled against the iron grate.', detailedDesc: 'Beneath the top layer of soot, scraps of heavy cream stationery remain legible around the singed edges.', isHiddenSpot: true },
          { name: 'Tall Bookshelf', shortDesc: 'Leather law volumes wedged unevenly beside a wall sconce.', detailedDesc: 'Two volumes sit slightly proud of the row, concealing a shallow hollow milled into the paneling.', isHiddenSpot: true },
          { name: 'Garden Window', shortDesc: 'Tall casement window with rain running down the inside lip.', detailedDesc: 'The brass latch shows fresh horizontal scratches—consistent with forced or hurried manipulation.' },
        ],
      },
      {
        key: 'parlor',
        name: 'Drawing Parlor',
        category: 'Common Room',
        atmosphere: 'Low velvet armchairs circle a silent gramophone and sideboard stocked with cut crystal.',
        imageUrl: './images/scene-mansion.jpg',
        objects: [
          { name: 'Drinks Sideboard', shortDesc: 'Half-empty decanters and mismatched tumblers on a silver tray.', detailedDesc: 'One glass has been wiped hastily with a linen napkin, leaving streaks along the rim.' },
          { name: 'Coat Rack & Umbrella Stand', shortDesc: 'Damp wool coats crowding the hall alcove.', detailedDesc: 'A dark trench coat pocket still holds a damp ticket stub and faint traces of garden grit.' },
          { name: 'Side Table Drawer', shortDesc: 'Inlaid table beside the bay window.', detailedDesc: 'Tucked beneath old calling cards lies a bundle of folded correspondence.', isHiddenSpot: true },
        ],
      },
      {
        key: 'kitchen',
        name: 'Service Kitchen',
        category: 'Service Wing',
        atmosphere: 'Cold porcelain tile, hanging copper pans, and a back door leading to the rain-soaked alley.',
        imageUrl: './images/scene-hotel.jpg',
        objects: [
          { name: 'Waste Bin', shortDesc: 'Metal bin wedged beneath the butcher block.', detailedDesc: 'Among coffee grounds and torn wax paper sits a discarded cloth smeared near the hem.', isHiddenSpot: true },
          { name: 'Service Bell Panel', shortDesc: 'Mechanical indicator board linking rooms upstairs.', detailedDesc: 'The pencil log beside it shows odd gaps where calls were noted late or erased.' },
          { name: 'Pantry Cabinet', shortDesc: 'Tall pantry holding preserves, tonics, and household solvents.', detailedDesc: 'One small glass bottle is missing from the upper shelf; a faint ring remains in the dust.' },
        ],
      },
      {
        key: 'conservatory',
        name: 'Glass Conservatory',
        category: 'Exterior Wing',
        atmosphere: 'Condensation beads across wrought-iron mullions while wet ferns sway behind a single lantern.',
        imageUrl: './images/scene-estate.jpg',
        objects: [
          { name: 'Stone Bench', shortDesc: 'Weathered bench beside the south courtyard door.', detailedDesc: 'Muddy heel prints cluster near the bench leg, tapering off toward the stone walkway.' },
          { name: 'Potting Table', shortDesc: 'Clay pots, shears, and wooden plant tags.', detailedDesc: 'Beneath a folded burlap sack lies a dry rag folded neatly around something metallic.', isHiddenSpot: true },
          { name: 'Courtyard Gate', shortDesc: 'Wrought-iron latch smeared with oil.', detailedDesc: 'The outer bolt was slid from inside, yet the gravel beyond shows fresh disturbance.' },
        ],
      },
      {
        key: 'office',
        name: 'Private Accounting Room',
        category: 'Restricted Room',
        atmosphere: 'Locked steel cabinets and a banker lamp glowing over rows of numbered ledgers.',
        imageUrl: './images/scene-office.jpg',
        objects: [
          { name: 'Steel Filing Cabinet', shortDesc: 'Four-drawer archive secured by a scratched brass lock.', detailedDesc: 'The third drawer holds private financial records stamped with late-night revisions.' },
          { name: 'Wall Safe', shortDesc: 'Recessed safe hidden behind a framed harbor chart.', detailedDesc: 'The dial grease is smudged—recently turned within the last few hours.', isHiddenSpot: true },
          { name: 'Desk Lamp & Blotter', shortDesc: 'Green-shaded lamp above a tidy ledger.', detailedDesc: 'Faint reversed impressions on the clean blotter reveal figures pressed through an earlier sheet.' },
        ],
      },
      {
        key: 'guest_suite',
        name: 'North Guest Suite',
        category: 'Private Quarters',
        atmosphere: 'Heavy drapes muffle the storm outside; an unpacked leather valise rests by the wardrobe.',
        imageUrl: './images/scene-hotel.jpg',
        objects: [
          { name: 'Leather Wardrobe', shortDesc: 'Cedar-lined armoire smelling faintly of tobacco and camphor.', detailedDesc: 'A cufflink sits loose in the lower corner beside a damp pair of dress shoes.' },
          { name: 'Vanity Mirror', shortDesc: 'Gilded mirror flanked by low amber sconces.', detailedDesc: 'Behind the bevel sits a neatly torn edge of a receipt.', isHiddenSpot: true },
          { name: 'Bedside Nightstand', shortDesc: 'Small drawer holding a pocket watch and sleeping powders.', detailedDesc: 'The watch glass is fine, though its alarm indicator was nudged back.' },
        ],
      },
    ],
  },
  {
    scenario: 'hotel',
    scenarioLabel: 'Hotel Murder',
    titlePatterns: ['Suite 402 at {venue}', 'Checkout After Midnight', 'The Quiet Floor of {venue}'],
    venueNames: ['The Mercer Grand', 'Hotel Belvedere', 'The Astor Arms', 'Kestrel Palace Hotel'],
    settingDescription: 'An aging grand hotel where night porters keep discreet ledgers and every closed door hides a private errand.',
    heroImageUrl: './images/scene-hotel.jpg',
    rooms: [
      {
        key: 'suite',
        name: 'Suite 402',
        category: 'Crime Scene',
        atmosphere: 'An arched window frames neon rain over the boulevard. The brass suite door stands ajar.',
        imageUrl: './images/scene-hotel.jpg',
        objects: [
          { name: 'Suite Writing Table', shortDesc: 'Hotel stationery beside an unsealed envelope.', detailedDesc: 'Fresh indentation marks on the notepad show the last message penned in haste.' },
          { name: 'Wardrobe Interior', shortDesc: 'Dark mahogany closet holding spare blankets.', detailedDesc: 'Tucked under a folded wool throw lies an unlogged spare passkey.', isHiddenSpot: true },
          { name: 'Arched Window Sill', shortDesc: 'Velvet curtains drawn half-shut over the rain-slick ledge.', detailedDesc: 'The window latch holds fine textile fibers snagged during movement.' },
          { name: 'Bathroom Basin', shortDesc: 'Porcelain sink with slightly damp marble counter.', detailedDesc: 'Faint residue clings to the chrome drain lip—someone washed up fast.' },
        ],
      },
      {
        key: 'lobby',
        name: 'Front Desk & Lobby',
        category: 'Common Area',
        atmosphere: 'A humming brass key rack, polished terrazzo tile, and a night register under green glass.',
        imageUrl: './images/scene-office.jpg',
        objects: [
          { name: 'Guest Register', shortDesc: 'Bound folio tracking late arrivals and key sign-outs.', detailedDesc: 'One entry is scratched over twice, though the room number remains readable.' },
          { name: 'Key Pigeonholes', shortDesc: 'Numbered wooden slots behind the mahogany counter.', detailedDesc: 'The spare hook for Suite 402 hangs empty—no checkout slip logged.', isHiddenSpot: true },
          { name: 'Message Cubby', shortDesc: 'Envelopes and slips awaiting morning pickup.', detailedDesc: 'A crisp folded note bears no postmark, only a hurried pencil timestamp.' },
        ],
      },
      {
        key: 'lounge',
        name: 'Mezzanine Lounge',
        category: 'Common Area',
        atmosphere: 'Smoked mirrors and dimmed brass lamps overlooking the rain-soaked entryway.',
        imageUrl: './images/scene-mansion.jpg',
        objects: [
          { name: 'Corner Booth', shortDesc: 'Tucked behind a pillar facing the elevator doors.', detailedDesc: 'Under the seat cushion rests a dropped receipt with an unusual tip amount.', isHiddenSpot: true },
          { name: 'Bar Ledger', shortDesc: 'Chalkboard and paper tab record for late drinks.', detailedDesc: 'Two expensive orders were billed to Suite 402 long after dinner ended.' },
          { name: 'Payphone Alcove', shortDesc: 'Heavy folding booth smelling of damp wool.', detailedDesc: 'A scrap of torn paper on the ledge carries a partial number.' },
        ],
      },
      {
        key: 'service_hall',
        name: 'Linen & Service Landing',
        category: 'Restricted Room',
        atmosphere: 'Stacked canvas carts and a rattling dumbwaiter connecting floors quietly after midnight.',
        imageUrl: './images/scene-train.jpg',
        objects: [
          { name: 'Laundry Chute', shortDesc: 'Iron hatch bolted at hip height.', detailedDesc: 'Caught on the inner lip is a single dark thread and a damp towel corner.', isHiddenSpot: true },
          { name: 'Maintenance Locker', shortDesc: 'Gray steel cabinet containing passcards and tools.', detailedDesc: 'One coil of wire and a tin of lubricant appear newly disturbed.' },
          { name: 'Timeclock Rack', shortDesc: 'Punched staff cards hanging in narrow slots.', detailedDesc: 'Two midnight punches overlap by barely six minutes.' },
        ],
      },
      {
        key: 'courtyard',
        name: 'Rear Alley Courtyard',
        category: 'Exterior',
        atmosphere: 'Wet cobblestones lit by a single iron sconce behind the hotel delivery gate.',
        imageUrl: './images/scene-estate.jpg',
        objects: [
          { name: 'Delivery Dumpster', shortDesc: 'Heavy iron bin beneath the fire escape.', detailedDesc: 'Wedged behind bundled newspapers is a crushed parcel tied with twine.', isHiddenSpot: true },
          { name: 'Fire Escape Steps', shortDesc: 'Dripping wrought iron rising toward floor four.', detailedDesc: 'Clean boot marks cut through the soot on the lower landing.' },
          { name: 'Meter Box', shortDesc: 'Lockable brass utility housing on the brick wall.', detailedDesc: 'The interior fuse clip was briefly pulled—reset just minutes later.' },
        ],
      },
    ],
  },
  {
    scenario: 'train',
    scenarioLabel: 'Train Mystery',
    titlePatterns: ['Sleeper Car No. 7', 'The Midnight Express to {last}', 'Rain on the {venue}'],
    venueNames: ['Starlight Express', 'Northern Continental', 'The Ironbound Limited', 'Vesper Night Line'],
    settingDescription: 'A storm-bound sleeper train halted at a misty siding where nobody could board—and nobody could leave unseen.',
    heroImageUrl: './images/scene-train.jpg',
    rooms: [
      {
        key: 'compartment',
        name: 'Berth 7 Compartment',
        category: 'Crime Scene',
        atmosphere: 'Walnut paneling creaks around rain-beaded glass and a single warm brass reading lamp.',
        imageUrl: './images/scene-train.jpg',
        objects: [
          { name: 'Folding Table', shortDesc: 'Small brass-rimmed shelf by the fogged window.', detailedDesc: 'An untouched tumbler sits beside a leather satchel left unclasped.' },
          { name: 'Upper Berth Rack', shortDesc: 'Luggage netting tucked above the wool blanket.', detailedDesc: 'Wedge-hidden behind a folded rug lies a slender object wrapped in newspaper.', isHiddenSpot: true },
          { name: 'Compartment Door Bolt', shortDesc: 'Heavy brass sliding latch inside the frame.', detailedDesc: 'Oil marks on the outer keyhole contradict the claim that the door stayed shut.' },
          { name: 'Under-Seat Heater', shortDesc: 'Slatted brass grate running warm beneath the cushions.', detailedDesc: 'A scorched paper edge peeks out from between the metal fins.', isHiddenSpot: true },
        ],
      },
      {
        key: 'dining_car',
        name: 'Dining Car',
        category: 'Common Area',
        atmosphere: 'White linen tables sway subtly beneath shaded table lamps and clinking silver.',
        imageUrl: './images/scene-mansion.jpg',
        objects: [
          { name: 'Steward Pantry', shortDesc: 'Narrow galley stacked with china and service trays.', detailedDesc: 'One duplicate meal ticket bears handwriting unlike the steward’s.' },
          { name: 'Corner Booth', shortDesc: 'Deep velvet booth nearest the coupling door.', detailedDesc: 'Tucked under the carpet lip rests a bent ticket stub.', isHiddenSpot: true },
          { name: 'Menu Chalkboard', shortDesc: 'Dinner service board with a handwritten final seating note.', detailedDesc: 'The last table reservation was erased and replaced in darker ink.' },
        ],
      },
      {
        key: 'baggage_car',
        name: 'Baggage & Mail Car',
        category: 'Restricted Room',
        atmosphere: 'Padlocked cedar trunks, canvas mail sacks, and swaying iron lanterns over bare timber.',
        imageUrl: './images/scene-estate.jpg',
        objects: [
          { name: 'Manifest Clipboard', shortDesc: 'Numbered cargo tags secured with a brass clip.', detailedDesc: 'A sealed dispatch case changed hands without a recipient signature.' },
          { name: 'Rear Trunk Stack', shortDesc: 'Heavy leather suitcases strapped against the wall.', detailedDesc: 'Behind the largest steamer trunk sits a stained handkerchief.', isHiddenSpot: true },
          { name: 'Side Sliding Door', shortDesc: 'Heavy latch crusted with rain grit.', detailedDesc: 'Fresh drizzle pools inside the sill—opened while stopped at the siding.' },
        ],
      },
      {
        key: 'observation',
        name: 'Rear Observation Deck',
        category: 'Exterior',
        atmosphere: 'Red tail lamps bleed across glistening steel rails vanishing into mountain mist.',
        imageUrl: './images/scene-estate.jpg',
        objects: [
          { name: 'Iron Railing', shortDesc: 'Cold wet guardrail overhanging the track bed.', detailedDesc: 'A metallic scrape runs along the center stanchion.' },
          { name: 'Brake Wheel Alcove', shortDesc: 'Shadowed housing beside the canvas vestibule.', detailedDesc: 'Crammed behind the housing is a damp wool glove.', isHiddenSpot: true },
          { name: 'Coal Locker', shortDesc: 'Low hinged lid near the lantern mount.', detailedDesc: 'Smudged prints trace the painted edge.' },
        ],
      },
      {
        key: 'conductor_office',
        name: 'Conductor’s Booth',
        category: 'Restricted Room',
        atmosphere: 'Tight walnut cubby filled with punch tools, lantern wicks, and departure logs.',
        imageUrl: './images/scene-office.jpg',
        objects: [
          { name: 'Route & Signal Log', shortDesc: 'Official ledger recording unscheduled stops and knocks.', detailedDesc: 'The siding halt lasted 22 minutes—long enough to cross two cars unseen.' },
          { name: 'Ticket Punch Rack', shortDesc: 'Unique shaped punches hanging above the desk.', detailedDesc: 'One punch is missing its cord loop.' },
          { name: 'Lockbox Drawer', shortDesc: 'Small steel cashbox bolted under the stool.', detailedDesc: 'Inside sits a sealed telegram never delivered to Berth 7.', isHiddenSpot: true },
        ],
      },
    ],
  },
  {
    scenario: 'estate',
    scenarioLabel: 'Country Estate Murder',
    titlePatterns: ['Fog Over {venue}', 'The Glasshouse Inquiry', 'Last Light at {venue}'],
    venueNames: ['Moorgate Estate', 'Ravenscroft Grange', 'Thornfield Priory', 'Briarwood Manor'],
    settingDescription: 'A stone country estate cut off by fog and flooded lanes, where a single lantern lights the conservatory across the courtyard.',
    heroImageUrl: './images/scene-estate.jpg',
    rooms: [
      {
        key: 'glasshouse',
        name: 'Stone Conservatory',
        category: 'Crime Scene',
        atmosphere: 'Rain hammers arched glass panes while hanging brass light catches dark wet ferns.',
        imageUrl: './images/scene-estate.jpg',
        objects: [
          { name: 'Botanical Worktable', shortDesc: 'Slate slab covered in specimen jars and clipped stems.', detailedDesc: 'One vial rests unstoppered beside a damp scrap of handwritten label.' },
          { name: 'Iron Drain Grate', shortDesc: 'Floor grate gathering rainwater near the stone curb.', detailedDesc: 'Wedged sideways against the iron teeth lies a small decisive clue.', isHiddenSpot: true },
          { name: 'Glasshouse Door', shortDesc: 'Heavy iron-framed door swollen slightly by damp.', detailedDesc: 'A smear of dark garden loam marks the inside brass handle.' },
          { name: 'Fern Planter', shortDesc: 'Deep stone urn tucked in the dim east corner.', detailedDesc: 'Something hard sits pressed just beneath the damp moss.', isHiddenSpot: true },
        ],
      },
      {
        key: 'hall',
        name: 'Great Hall',
        category: 'Common Area',
        atmosphere: 'Tall oak stairs vanish into darkness above a cold hearth and grandfather clock.',
        imageUrl: './images/scene-mansion.jpg',
        objects: [
          { name: 'Grandfather Clock', shortDesc: 'Tall walnut case with a brass pendulum swinging steady.', detailedDesc: 'Pencil marks inside the chime door show someone manually wound it off-hour.' },
          { name: 'Entry Table', shortDesc: 'Silver salver holding post, keys, and driving gloves.', detailedDesc: 'An opened envelope bears a solicitor’s wax seal cracked neatly from the side.' },
          { name: 'Coat Cupboard', shortDesc: 'Deep alcove under the main stair.', detailedDesc: 'A muddy lantern hangs tucked behind spare mackintoshes.', isHiddenSpot: true },
        ],
      },
      {
        key: 'office',
        name: 'Estate Steward’s Office',
        category: 'Restricted Room',
        atmosphere: 'Boundary maps, rent ledgers, and brass scales bathed in warm banker-lamp light.',
        imageUrl: './images/scene-office.jpg',
        objects: [
          { name: 'Deed & Ledger Chest', shortDesc: 'Iron-bound chest resting beside the filing stacks.', detailedDesc: 'Recent transfers show disputed land sales hastily initialed.' },
          { name: 'Wall Map Frame', shortDesc: 'Survey map of the moorland and drain culverts.', detailedDesc: 'A hidden key tag hangs taped inside the bottom edge.', isHiddenSpot: true },
          { name: 'In-Tray Basket', shortDesc: 'Wire tray piled with overdue notices and telegrams.', detailedDesc: 'The bottom sheet carries an unsigned warning written in block capitals.' },
        ],
      },
      {
        key: 'cellar',
        name: 'Wine & Boiler Cellar',
        category: 'Restricted Room',
        atmosphere: 'Low stone vaults humming quietly with damp pipes and dusty vintage racks.',
        imageUrl: './images/scene-hotel.jpg',
        objects: [
          { name: 'Ash & Furnace Bin', shortDesc: 'Warm soot beside the old iron boiler door.', detailedDesc: 'Unburned ribbon and paper edges lie tucked beneath cold clinkers.', isHiddenSpot: true },
          { name: 'Circuit Breaker Box', shortDesc: 'Heavy iron switchboard feeding the outer courtyard.', detailedDesc: 'The conservatory switch is warm from a brief shutoff.' },
          { name: 'Storage Alcove', shortDesc: 'Crate racks smelling of cork and damp plaster.', detailedDesc: 'A wooden crate carries fresh drag marks across the stone dust.' },
        ],
      },
      {
        key: 'lodging',
        name: 'East Guest Lodge',
        category: 'Private Quarters',
        atmosphere: 'Rain ticks against dormer panes; a traveling trunk lies latched beneath the quilt.',
        imageUrl: './images/scene-train.jpg',
        objects: [
          { name: 'Writing Bureau', shortDesc: 'Drop-front desk scattered with envelopes and blotting paper.', detailedDesc: 'A draft letter never sent remains half-folded inside the pigeonhole.' },
          { name: 'Fireplace Mantle', shortDesc: 'Carved stone ledge holding brass matches and snapshots.', detailedDesc: 'A photograph sits tucked face-down behind the clock.', isHiddenSpot: true },
          { name: 'Luggage Rack', shortDesc: 'Leather grip smelling faintly of coal smoke.', detailedDesc: 'One brass buckle carries a tiny smear of conservatory paint.' },
        ],
      },
    ],
  },
  {
    scenario: 'corporate',
    scenarioLabel: 'Corporate Murder',
    titlePatterns: ['After Hours at {venue}', 'The Corner Office Ledger', 'Red Ink at {venue}'],
    venueNames: ['Halstead & Vance', 'Sterling Meridian', 'Calder Holdings', 'Alden Capital Tower'],
    settingDescription: 'A rain-lashed executive floor high above the street, where filing cabinets guard years of quiet fraud and cutthroat ambition.',
    heroImageUrl: './images/scene-office.jpg',
    rooms: [
      {
        key: 'exec_office',
        name: 'Executive Corner Office',
        category: 'Crime Scene',
        atmosphere: 'Venetian blinds slice city headlights across polished mahogany and steel drawers.',
        imageUrl: './images/scene-office.jpg',
        objects: [
          { name: 'Mahogany Desk', shortDesc: 'Pristine blotter beside an upturned tumbler and fountain pen.', detailedDesc: 'Under the desk mat sits a torn corner of a confidential transfer order.' },
          { name: 'Steel Filing Stack', shortDesc: 'Numbered cabinet drawers labeled by fiscal quarter.', detailedDesc: 'The bottom drawer hides an unmarked brown dossier.', isHiddenSpot: true },
          { name: 'Blinds & Window Latch', shortDesc: 'Wide corner glazing overlooking drenched traffic below.', detailedDesc: 'Fingerprints smudge the brass pull rod at an awkward height.' },
          { name: 'Shredder / Waste Can', shortDesc: 'Metal waste basket tucked inside the knee well.', detailedDesc: 'Several unshredded strips survived near the bottom rim.', isHiddenSpot: true },
        ],
      },
      {
        key: 'boardroom',
        name: 'Boardroom B',
        category: 'Common Area',
        atmosphere: 'Long oak conference table reflecting pale overhead fixtures and empty leather chairs.',
        imageUrl: './images/scene-mansion.jpg',
        objects: [
          { name: 'Presentation Easel', shortDesc: 'Charts propped upright against the wall.', detailedDesc: 'The back sheet holds scribbled initials and angry red margins.' },
          { name: 'Coffee Credenza', shortDesc: 'Porcelain carafes, sugar bowls, and stacked napkins.', detailedDesc: 'A small crumpled packet lies hidden beneath the tray liner.', isHiddenSpot: true },
          { name: 'Visitor Log Book', shortDesc: 'Sign-in pad clipped to the brass lectern.', detailedDesc: 'Two departure times appear written with the same pen after the fact.' },
        ],
      },
      {
        key: 'reception',
        name: 'Executive Reception',
        category: 'Common Area',
        atmosphere: 'Check-in desk, marble pillars, and elevator dials glowing softly in the dim lobby.',
        imageUrl: './images/scene-hotel.jpg',
        objects: [
          { name: 'Badge & Key Log', shortDesc: 'Security sign-in ledger kept behind the desk glass.', detailedDesc: 'An after-hours entry matches a key card reported lost two days ago.' },
          { name: 'Coat Closet', shortDesc: 'Tall sliding door beside the stairwell.', detailedDesc: 'A spare umbrella drips onto a neatly folded scarf.', isHiddenSpot: true },
          { name: 'Switchboard / Desk Phone', shortDesc: 'Internal directory beside message slips.', detailedDesc: 'The last dial sheet records a terse three-minute exchange.' },
        ],
      },
      {
        key: 'archives',
        name: 'Records & Vault Room',
        category: 'Restricted Room',
        atmosphere: 'Narrow aisles of boxed audits smelling of dry toner and cold concrete.',
        imageUrl: './images/scene-train.jpg',
        objects: [
          { name: 'Audit Box 14', shortDesc: 'Labelled Q3 Reconciliation—seal broken along the tape.', detailedDesc: 'Pages 18 through 22 were swapped with cleaner reprints.' },
          { name: 'Overhead Duct Panel', shortDesc: 'Loose steel ceiling hatch over the back aisle.', detailedDesc: 'Resting inside the lip lies a hidden flash-drive / ledger roll.', isHiddenSpot: true },
          { name: 'Microfilm / Terminal Desk', shortDesc: 'Dedicated review station glowing faintly.', detailedDesc: 'Recent access history points to a late-night export.' },
        ],
      },
      {
        key: 'rooftop',
        name: 'Stairwell & Courtyard Exit',
        category: 'Exterior',
        atmosphere: 'Damp concrete steps opening onto a rain-soaked service terrace.',
        imageUrl: './images/scene-estate.jpg',
        objects: [
          { name: 'Door Sensor Plate', shortDesc: 'Brass latch taped loosely over the strike plate.', detailedDesc: 'Someone propped the door open long enough to re-enter without logging.' },
          { name: 'Planter Ledge', shortDesc: 'Wet concrete trough bordering the alley wall.', detailedDesc: 'Buried near the rim sits a cold discarded accessory.', isHiddenSpot: true },
          { name: 'Service Intercom', shortDesc: 'Muted metal speaker box by the gate.', detailedDesc: 'A fresh scuff mark runs across the painted frame.' },
        ],
      },
    ],
  },
];

export const FIRST_NAMES = [
  'Arthur', 'Beatrice', 'Clara', 'Julian', 'Eleanor', 'Vincent', 'Margot', 'Thomas',
  'Nadia', 'Edward', 'Sylvia', 'Hector', 'Irene', 'Marcus', 'Lydia', 'Frederick',
  'Camille', 'Gideon', 'Helena', 'Roland', 'Miriam', 'Victor', 'Estelle', 'Owen',
  'Simone', 'Charles', 'Tessa', 'Leonard', 'Dahlia', 'Martin', 'Vera', 'Simon',
];

export const LAST_NAMES = [
  'Mercer', 'Vance', 'Alder', 'Blackwood', 'Sterling', 'Kestrel', 'Halstead', 'Calder',
  'Ashford', 'Whitaker', 'Rowan', 'Thorne', 'Langley', 'Hargreaves', 'Cromwell', 'Delaney',
  'Sinclair', 'Fairfax', 'Moreau', 'Bramwell', 'Holloway', 'Linden', 'Sutton', 'Harlow',
];

export const VICTIM_OCCUPATIONS = [
  'Estate Collector & Philanthropist',
  'Senior Managing Partner',
  'Investigative Archivist',
  'Shipping Syndicate Director',
  'Rare Book Dealer',
  'Theater Impresario',
  'Private Banker',
  'Industrial Chemist',
  'Art Appraiser & Curator',
  'Municipal Magistrate',
];

export const SUSPECT_OCCUPATIONS = [
  'Personal Secretary', 'Estate Solicitor', 'Family Physician', 'Chief Accountant',
  'Art Restorer', 'Head Steward', 'Business Rival', 'Estranged Sibling',
  'Former Partner', 'Night Porter', 'Private Archivist', 'Journalist',
  'Insurance Adjuster', 'Botanist & Caretaker', 'Security Consultant', 'Opera Soprano',
];

export const APPEARANCE_NOTES = [
  'Tall, composed posture, silver watch chain, always glancing at the doorway.',
  'Sharp tortoiseshell spectacles, ink-stained cuff, impeccably pressed collar.',
  'Sharp-featured, dark wool overcoat smelling faintly of rain and cedar.',
  'Quiet voice, manicured hands, keeps a small brass lighter in the palm.',
  'Restless fingers, dark eyes tucked beneath the brim of a damp hat.',
  'Immaculate tailoring, faint scar above the left brow, measured smile.',
  'Weathered knuckles, heavy boots polished to a dull sheen, unblinking gaze.',
  'Elegant silhouette, subtle scent of lavender and cold tobacco ash.',
  'Slightly stooped shoulders, wire-rimmed glasses, neatly folded handkerchief.',
];

export interface PersonalityPack {
  id: PersonalityArchetype;
  label: string;
  greetings: string[];
  deflects: string[];
  nervous: string[];
  cooperative: string[];
  caught: string[];
}

export const PERSONALITIES: Record<PersonalityArchetype, PersonalityPack> = {
  stoic: {
    id: 'stoic',
    label: 'Stoic',
    greetings: ['Make it brief, detective. The hour is late and facts matter more than nerves.'],
    deflects: ['Speculation wastes both our evenings. Ask me what I actually saw.'],
    nervous: ['I do not repeat myself lightly, detective. You are reading too much into silence.'],
    cooperative: ['Very well. If it puts this business to rest, I will tell you plainly.'],
    caught: ['...Fair enough. I lied about that detail. You have sharper eyes than most.'],
  },
  calculated: {
    id: 'calculated',
    label: 'Calculated',
    greetings: ['Please, sit down. I assume you have a warrant, a theory, or merely curiosity?'],
    deflects: ['A clever question, though wholly unsupported by record. Care to rephrase?'],
    nervous: ['That conclusion rests on a remarkably fragile chain of assumptions.'],
    cooperative: ['Since you already hold half the ledger, withholding the rest is inefficient.'],
    caught: ['You timed that well. I underestimated what survived the night.'],
  },
  defensive: {
    id: 'defensive',
    label: 'Defensive',
    greetings: ['If you are here to pin this on me, save your breath. I had nothing to do with it.'],
    deflects: ['Everyone in this building had grievances! Why start interrogating me?'],
    nervous: ['Stop twisting my words. I told you where I was—twice now!'],
    cooperative: ['Look, I hated how things looked, alright? I will tell you the truth.'],
    caught: ['Fine! Yes, I hid it—because I knew exactly how it would look to someone like you!'],
  },
  gossipy: {
    id: 'gossipy',
    label: 'Gossipy',
    greetings: ['Oh, thank heavens—someone finally asking real questions around this place.'],
    deflects: ['Well, I never like speaking ill of people, though plenty of others deserve a hard look.'],
    nervous: ['Wait—who told you that? Because they certainly exaggerated my part in it.'],
    cooperative: ['Since we are trading confidences, here is what nobody upstairs wants you hearing.'],
    caught: ['All right, all right—I embellished the story! Please do not quote me to the others.'],
  },
  anxious: {
    id: 'anxious',
    label: 'Anxious',
    greetings: ['Is it... am I under arrest? I swear I only want to help clear this up.'],
    deflects: ['My memory is all blurred from the storm. Maybe I heard wrong.'],
    nervous: ['Please—I cannot be dragged into a murder inquiry. It would ruin everything!'],
    cooperative: ['Okay, okay... keeping quiet is making me sick. Let me explain what happened.'],
    caught: ['I am sorry! I panicked and lied because I was terrified you would blame me!'],
  },
  flamboyant: {
    id: 'flamboyant',
    label: 'Flamboyant',
    greetings: ['Ah, a detective in the rain. Do try not to make the tragedy dreadfully dull.'],
    deflects: ['How pedestrian. You mistake theater for guilt—every soul here wears a mask.'],
    nervous: ['Careful, detective. Accusations without grace tend to age horribly.'],
    cooperative: ['Very well, curtain up. You deserve the unedited truth for once.'],
    caught: ['Bravo. A devastating reveal—I suppose the clever lie ends here.'],
  },
};

export interface MethodTemplate {
  id: string;
  label: string;
  causeOfDeath: string;
  weapon: string;
  physicalClue: string;
  physicalDesc: string;
  forensicClue: string;
  forensicFinding: string;
  concealment: string;
  analysisMethod: 'fingerprint' | 'photograph' | 'document';
}

export const METHOD_TEMPLATES: MethodTemplate[] = [
  {
    id: 'blunt_brass',
    label: 'Blunt force with heavy brass fixture',
    causeOfDeath: 'Single depressed cranial fracture delivered from behind',
    weapon: 'Weighted brass candlestick / paperweight',
    physicalClue: 'Dented Brass Fixture',
    physicalDesc: 'A heavy brass fixture recently wiped clean, yet dark trace marks cling inside the ornate seam.',
    forensicClue: 'Lifted Smudge Impression',
    forensicFinding: 'A partial ridge impression pulled from the brass base matches a suspect’s right thumb.',
    concealment: 'Wiped the exterior with a linen cloth and repositioned a chair to suggest a sudden collapse.',
    analysisMethod: 'fingerprint',
  },
  {
    id: 'poison_tonic',
    label: 'Poisoned late-evening drink',
    causeOfDeath: 'Acute alkaloid poisoning consistent with adulterated spirits',
    weapon: 'Amber glass vial of bitter extract',
    physicalClue: 'Stoppered Amber Vial',
    physicalDesc: 'A small glass dropper carrying faint crystalline residue and a bitter almond odor.',
    forensicClue: 'Glass Rim Swab',
    forensicFinding: 'Residual toxin inside the wiped tumbler matches the exact compound from the concealed vial.',
    concealment: 'Rinsed the primary glass and planted an empty sleeping-powder packet beside the victim.',
    analysisMethod: 'fingerprint',
  },
  {
    id: 'staged_fall',
    label: 'Staged accident / forced strike',
    causeOfDeath: 'Cervical trauma incompatible with a simple slip or fall',
    weapon: 'Length of braided cord & heavy doorstop',
    physicalClue: 'Frayed Silk Cord',
    physicalDesc: 'Snapped cord bearing tight compression marks unrelated to luggage or drapery.',
    forensicClue: 'Impact Angle Photograph',
    forensicFinding: 'Fracture geometry and floor scuff lines prove the body was moved after impact.',
    concealment: 'Left the window latch unfastened and arranged personal belongings to imply an intruder or stumble.',
    analysisMethod: 'photograph',
  },
  {
    id: 'cold_blade',
    label: 'Concealed letter-opener blade',
    causeOfDeath: 'Narrow penetrating wound beneath the left collarbone',
    weapon: 'Monogrammed silver letter knife',
    physicalClue: 'Cleaned Silver Letter Knife',
    physicalDesc: 'A thin blade slipped back out of sequence; moisture sits trapped inside the handle guard.',
    forensicClue: 'Fiber & Guard Micro-Trace',
    forensicFinding: 'Minute threads and latent prints tucked beneath the ferrule match the culprit.',
    concealment: 'Burned the bloodied cuff rag in the grate and locked the door from outside using a spare key.',
    analysisMethod: 'fingerprint',
  },
  {
    id: 'tampered_hazard',
    label: 'Sabotaged gas / electrical fixture',
    causeOfDeath: 'Asphyxiation / shock caused by deliberate mechanical tampering',
    weapon: 'Insulated wire jumper / brass valve key',
    physicalClue: 'Notched Brass Valve Key',
    physicalDesc: 'A specialized tool bearing fresh brass shavings matching the sabotaged fitting.',
    forensicClue: 'Toolmark & Access Print',
    forensicFinding: 'Micro-scratches on the fitting align cleanly with the suspect’s hidden tool.',
    concealment: 'Restored the breaker/valve moments after the fatal interval to simulate an equipment fault.',
    analysisMethod: 'document',
  },
];

export interface MotiveTemplate {
  id: string;
  label: string;
  shortHook: string;
  docTitle: string;
  docBodyPattern: string;
  finTitle: string;
  finBodyPattern: string;
}

export const MOTIVE_TEMPLATES: MotiveTemplate[] = [
  {
    id: 'inheritance',
    label: 'Contested inheritance & rewritten will',
    shortHook: 'stood to lose the entire estate after a sudden revision',
    docTitle: 'Draft Codicil Letter',
    docBodyPattern: 'I intend to sign the amended codicil at dawn, removing {culprit} as primary beneficiary and placing the estate in public trust. — {victim}',
    finTitle: 'Estate Valuation Sheet',
    finBodyPattern: 'Projected inheritance value: {amount}. Revision memo flags {culprit} as "cut off pending morning signature."',
  },
  {
    id: 'blackmail',
    label: 'Silence before blackmail exposure',
    shortHook: 'was being pressed for hush money over an old scandal',
    docTitle: 'Unsigned Blackmail Note',
    docBodyPattern: 'Deliver {amount} before tomorrow noon, {culprit}, or the proof of what happened three winters ago reaches the board. — {victim}',
    finTitle: 'Repeated Cash Withdrawals',
    finBodyPattern: 'Four staggered withdrawals totaling nearly {amount} trace directly to {culprit}, stopping abruptly two weeks ago.',
  },
  {
    id: 'embezzlement',
    label: 'Covering up systematic embezzlement',
    shortHook: 'faced immediate arrest once the missing funds surfaced',
    docTitle: 'Private Audit Draft',
    docBodyPattern: 'Discrepancy confirmed: {amount} siphoned through shell accounts bearing the counter-signature of {culprit}. Confrontation set for tonight. — {victim}',
    finTitle: 'Altered Ledger Sheet',
    finBodyPattern: 'Column totals rewritten in a second ink to conceal a {amount} shortfall traced to accounts controlled by {culprit}.',
  },
  {
    id: 'revenge',
    label: 'Retribution for a ruined career',
    shortHook: 'blamed the victim for destroying a decade of work and reputation',
    docTitle: 'Suppressed Grievance Letter',
    docBodyPattern: 'You buried my name to save your own skin. Ten years later, {amount} in profits built on my wreckage is finally coming due. — {culprit}',
    finTitle: 'Settlement Release Copy',
    finBodyPattern: 'Archived payout of {amount} paid to silence a prior whistleblower complaint connected to {culprit}.',
  },
  {
    id: 'secret_affair',
    label: 'Exposing a hidden double life',
    shortHook: 'feared ruin if their secret liaison went public at dawn',
    docTitle: 'Torn Private Correspondence',
    docBodyPattern: 'If you expose us tomorrow, {victim}, everything I built collapses overnight. Please burn the photographs before midnight. — {culprit}',
    finTitle: 'Private Suite Receipts',
    finBodyPattern: 'Recurring off-ledger charges totaling {amount} billed quietly under an alias linked to {culprit}.',
  },
  {
    id: 'buried_crime',
    label: 'Preventing exposure of a prior crime',
    shortHook: 'realized the victim had unearthed proof of a past felony',
    docTitle: 'Archived Case Clipping',
    docBodyPattern: 'Re-opened inquiry note pinned to margin: "Ask {culprit} why the original report vanished — value of cover-up {amount}."',
    finTitle: 'Hush-Payment Wire Stub',
    finBodyPattern: 'Old transfer receipt matching {amount} routed to a witness tied directly to {culprit}’s earlier scandal.',
  },
];

export const INNOCENT_SECRETS = [
  {
    title: 'Concealed Gambling Debt',
    summary: 'owes substantial unpaid debts to private bookmakers and feared financial ruin becoming public.',
    lieReason: 'Slipped away privately to negotiate an extension with a creditor.',
    evName: 'IOU Ledger Slip',
    evDesc: 'A folded debt marker dated yesterday, confirming a desperate promise to pay before Friday.',
  },
  {
    title: 'Unauthorized Copy of Documents',
    summary: 'quietly photographed confidential contracts to protect their own employment—not to commit murder.',
    lieReason: 'Was copying paperwork down the hall when the storm hit and dreaded firing.',
    evName: 'Hidden Contract Copy',
    evDesc: 'A slightly blurred duplicate contract tucked out of sight with anxious margin notes.',
  },
  {
    title: 'Secret Romantic Rendezvous',
    summary: 'spent part of the evening meeting someone in secret and fabricated an alibi to protect their partner.',
    lieReason: 'Refused to name who they were meeting during the critical half-hour.',
    evName: 'Monogrammed Note Card',
    evDesc: 'A brief romantic note setting a quiet midnight rendezvous away from the crime scene.',
  },
  {
    title: 'Petty Theft of a Keepsake',
    summary: 'pocketed a valuable antique ring earlier that night intending to pawn it.',
    lieReason: 'Lied about entering the parlor to hide a petty theft, completely unrelated to the killing.',
    evName: 'Pawnshop Estimate Slip',
    evDesc: 'An appraisal slip for a missing heirloom ring dated earlier this week.',
  },
  {
    title: 'Unlicensed Medical / Legal Advice',
    summary: 'quietly concealed a professional error and panicked when detectives arrived.',
    lieReason: 'Destroyed an embarrassed memo that proves negligence, not homicide.',
    evName: 'Apologetic Draft Memo',
    evDesc: 'An unsent confession apologizing for a costly professional mistake.',
  },
];
