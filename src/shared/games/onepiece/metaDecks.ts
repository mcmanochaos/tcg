import type { OpCardDefinition, OpSavedDeck } from './types.ts';

/**
 * Os 5 decks do meta OP-18 (tier list de dezembro/2026), transcritos de
 * listas reais de torneio — substituem os starter decks como decks
 * principais do One Piece. Dados auditados contra a optcgapi.com em
 * 30/12/2026 (fixture em __tests__/optcgApiFixture.json); efeitos
 * estruturados em effects.ts (OP_META_STRUCTURED_EFFECTS) e inertes
 * documentados em OP_INERT_EFFECTS.
 *
 * Quirks da API corrigidos aqui e cobertos pelo teste de fixture:
 * - OP18-061 (Iceburg): card_power/sub_types/counter_amount trocados na
 *   API; valores reais (poder 0, Counter +1000, Water Seven/Galley-La)
 *   confirmados no optcgdeckexplorer.com.
 * - Textos com sinal de menos omitido ("DON!! 1:" = DON!! -1,
 *   "give ... Characters 1000 power" = -1000) restaurados.
 * - P-107 e PRB02-005 existem na API normalmente.
 */
const OP_META_DEFINITIONS: Record<string, OpCardDefinition> = {
 "OP09-042": {
  "code": "OP09-042",
  "name": "Buggy",
  "category": "leader",
  "colors": [
   "Blue"
  ],
  "cost": 0,
  "power": 5000,
  "life": 5,
  "traits": [
   "The Four Emperors",
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[Activate: Main] You may rest 5 of your DON!! cards and trash 1 card from your hand: Play up to 1 \"Cross Guild\" type Character card from your hand.",
  "imageUrl": "/api/onepiece/image/OP09-042"
 },
 "OP09-056": {
  "code": "OP09-056",
  "name": "Mr.3(Galdino)",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Former Baroque Works",
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 4 cards from the top of your deck; reveal up to 1 \"Cross Guild\" type card or card with a type including \"Baroque Works\" other than [Mr.3(Galdino)] and add it to your hand. Then, place the rest at the bottom of your deck in any order.",
  "imageUrl": "/api/onepiece/image/OP09-056"
 },
 "OP18-047": {
  "code": "OP18-047",
  "name": "Mr.1 (Daz.Bonez)",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 2,
  "power": 3000,
  "counter": 2000,
  "traits": [
   "Former Baroque Works",
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[On Play] Your Leader with the {Cross Guild} type or a type including \"Baroque Works\" gains [Unblockable] during this turn.\n(This card cannot be blocked.)",
  "imageUrl": "/api/onepiece/image/OP18-047"
 },
 "OP18-051": {
  "code": "OP18-051",
  "name": "Mr.4 & Miss.Merry Christmas",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 2,
  "power": 3000,
  "counter": 1000,
  "traits": [
   "Baroque Works"
  ],
  "keywords": [],
  "effectText": "[DON!!×1] This Character gains +1000 power.\n[On Play] You may rest 5 of your DON!! cards: Place up to 1 Character with a cost of 6 or less and up to 1 Character with a cost of 5 or less at the bottom of the owner's deck in any order of the owner's choosing.",
  "imageUrl": "/api/onepiece/image/OP18-051"
 },
 "EB05-021": {
  "code": "EB05-021",
  "name": "Alvida",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 9,
  "power": 7000,
  "counter": 1000,
  "traits": [
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 2 cards and play up to 1 {Cross Guild} type Character card with a cost of 8 or less from your hand. Then, you cannot play Character cards during this turn.\n[When Attacking] Negate the effect of up to 1 of your opponent's Characters during this turn.",
  "imageUrl": "/api/onepiece/image/EB05-021"
 },
 "EB05-028": {
  "code": "EB05-028",
  "name": "Boa Hancock",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 4,
  "power": 5000,
  "counter": 1000,
  "traits": [
   "Kuja Pirates",
   "The Seven Warlords of the Sea",
   "Impel Down"
  ],
  "keywords": [],
  "effectText": "[On Play] If your opponent has 9 or more cards in their hand, they trash 4 cards from their hand.",
  "imageUrl": "/api/onepiece/image/EB05-028"
 },
 "ST25-002": {
  "code": "ST25-002",
  "name": "Cabaji",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 4,
  "power": 1000,
  "counter": 2000,
  "traits": [
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "If you have 2 or more Characters with a base cost of 5 or more, this Character gains [Blocker] and +1 cost.\n(After your opponent declares an attack, you may rest this card to make it the new target of the attack.)\n[Opponent's Turn] This Character gains +5000 power.",
  "imageUrl": "/api/onepiece/image/ST25-002"
 },
 "ST25-005": {
  "code": "ST25-005",
  "name": "Mohji",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 4,
  "power": 1000,
  "counter": 2000,
  "traits": [
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "If you have 2 or more Characters with a base cost of 5 or more, this Character gains [Blocker] and +1 cost.\n(After your opponent declares an attack, you may rest this card to make it the new target of the attack.)\n[On K.O.] If your Leader is [Buggy] and you have 3 or less cards in your hand, draw 1 card.",
  "imageUrl": "/api/onepiece/image/ST25-005"
 },
 "OP16-056": {
  "code": "OP16-056",
  "name": "Mr.3(Galdino)",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 4,
  "power": 5000,
  "counter": 1000,
  "traits": [
   "Impel Down",
   "Former Baroque Works"
  ],
  "keywords": [],
  "effectText": "[Activate: Main] You may trash this Character: Draw 2 cards, and up to 1 of your opponent's Characters with a cost of 9 or less cannot attack until the end of your opponent's next End Phase.",
  "imageUrl": "/api/onepiece/image/OP16-056"
 },
 "OP12-049": {
  "code": "OP12-049",
  "name": "Buggy",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 6,
  "power": 7000,
  "counter": 2000,
  "traits": [
   "The Four Emperors",
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "",
  "imageUrl": "/api/onepiece/image/OP12-049"
 },
 "OP09-048": {
  "code": "OP09-048",
  "name": "Dracule Mihawk",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 6,
  "power": 7000,
  "traits": [
   "Cross Guild"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.)\n[On Play] Draw 2 cards and trash 1 card from your hand.",
  "imageUrl": "/api/onepiece/image/OP09-048"
 },
 "ST25-003": {
  "code": "ST25-003",
  "name": "Crocodile & Mihawk",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 8,
  "power": 7000,
  "traits": [
   "Former Baroque Works",
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 2 cards and trash 1 card from your hand. Then, play up to 1 \"Cross Guild\" type Character card with a cost of 4 or less from your hand.\n[Once Per Turn] If your \"Cross Guild\" type Character would be removed from the field by your opponent's effect, you may trash 1 card from your hand instead.",
  "imageUrl": "/api/onepiece/image/ST25-003"
 },
 "OP09-051": {
  "code": "OP09-051",
  "name": "Buggy",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 10,
  "power": 12000,
  "traits": [
   "The Four Emperors",
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[On Play] Place up to 1 of your opponent's Characters at the bottom of the owner's deck. Then, if you do not have 5 Characters with a cost of 5 or more, place this Character at the bottom of the owner's deck.",
  "imageUrl": "/api/onepiece/image/OP09-051"
 },
 "OP09-057": {
  "code": "OP09-057",
  "name": "Cross Guild",
  "category": "event",
  "colors": [
   "Blue"
  ],
  "cost": 1,
  "power": 0,
  "traits": [
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[Main] Look at 4 cards from the top of your deck; reveal up to 1 \"Cross Guild\" type card and add it to your hand. Then, place the rest at the bottom of your deck in any order.\n[Trigger] Activate this card's [Main] effect.",
  "triggerText": "[Trigger] Activate this card's [Main] effect.",
  "imageUrl": "/api/onepiece/image/OP09-057"
 },
 "OP16-058": {
  "code": "OP16-058",
  "name": "The Prisoners Are Rioting!!",
  "category": "event",
  "colors": [
   "Blue"
  ],
  "cost": 1,
  "power": 0,
  "traits": [
   "Impel Down"
  ],
  "keywords": [],
  "effectText": "[Main] If you have 10 DON!! cards on your field, all of your [Prisoner of Impel Down] cards' base power becomes 7000 during this turn.\n[Counter] Up to 1 of your [Buggy] gains +4000 power during this battle.",
  "counterEventPower": 4000,
  "counterEventTargetName": "Buggy",
  "imageUrl": "/api/onepiece/image/OP16-058"
 },
 "OP09-060": {
  "code": "OP09-060",
  "name": "Emptee Bluffs Island",
  "category": "stage",
  "colors": [
   "Blue"
  ],
  "cost": 1,
  "power": 0,
  "traits": [
   "Cross Guild"
  ],
  "keywords": [],
  "effectText": "[Activate: Main] You may place 2 cards from your hand at the bottom of your deck in any order and rest this Stage: If your Leader has the \"Cross Guild\" type, draw 2 cards.",
  "imageUrl": "/api/onepiece/image/OP09-060"
 },
 "OP17-039": {
  "code": "OP17-039",
  "name": "Rocks.D.Xebec",
  "category": "leader",
  "colors": [
   "Blue"
  ],
  "cost": 0,
  "power": 5000,
  "life": 5,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[When Attacking] You may trash 1 card from your hand: Reveal 1 card from the top of your deck. If the revealed card's type includes \"Rocks Pirates\", draw 2 cards.",
  "imageUrl": "/api/onepiece/image/OP17-039"
 },
 "OP08-051": {
  "code": "OP08-051",
  "name": "Buckin",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Former Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[Your Turn] [On Play] Up to 1 of your [Edward Weevil] cards gains +2000 power during this turn.",
  "imageUrl": "/api/onepiece/image/OP08-051"
 },
 "OP17-050": {
  "code": "OP17-050",
  "name": "Streusen",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 1,
  "power": 2000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 2 cards from the top of your deck, reorganize them in any order and place them at the top or bottom of your deck. Then, draw 1 card.",
  "imageUrl": "/api/onepiece/image/OP17-050"
 },
 "OP17-045": {
  "code": "OP17-045",
  "name": "Kyo",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 2,
  "power": 4000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "If one of your Characters would be removed from the field by your opponent's effect, you may trash 2 cards from your hand instead.\n\n[On Play] Draw 1 card.",
  "imageUrl": "/api/onepiece/image/OP17-045"
 },
 "OP17-052": {
  "code": "OP17-052",
  "name": "Don Marlon",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 3,
  "power": 5000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] Add up to 1 blue Event with a cost of 0 from your trash to your hand.",
  "imageUrl": "/api/onepiece/image/OP17-052"
 },
 "OP17-054": {
  "code": "OP17-054",
  "name": "Miss Buckingham Stussy",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 3,
  "power": 5000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] Up to 1 of your opponent's Characters with a base cost of 6 or less cannot attack until the end of your opponent's next End Phase.\n[Activate:Main] You may rest 3 of your DON!! cards and this Character: Up to 1 of your opponent's Characters cannot attack until the end of your opponent's next End Phase.",
  "imageUrl": "/api/onepiece/image/OP17-054"
 },
 "OP17-046": {
  "code": "OP17-046",
  "name": "Gloriosa",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 4,
  "power": 1000,
  "traits": [
   "Amazon Lily",
   "Rocks Pirates"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.)[On Play] Place up to 1 Character with a cost of 5 or less at the bottom of the owner's deck.",
  "imageUrl": "/api/onepiece/image/OP17-046"
 },
 "OP17-042": {
  "code": "OP17-042",
  "name": "Kaido",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 4,
  "power": 6000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker]\n\n[On Play] You may reveal 3 cards with a type including \"Rocks Pirates\" from your hand: Give up to 1 of your opponent's Characters -3000 power during this turn.",
  "imageUrl": "/api/onepiece/image/OP17-042"
 },
 "OP17-049": {
  "code": "OP17-049",
  "name": "Charlotte Linlin",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 5,
  "power": 7000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] Your opponent chooses one:\n• Draw 2 cards.\n• Your opponent trashes 2 cards from their hand.\n[On Your Opponent's Attack] [Once Per Turn] You may trash 1 card from your hand: Up to 1 of your Leader or Characters gains +1000 power during this battle.",
  "imageUrl": "/api/onepiece/image/OP17-049"
 },
 "OP17-040": {
  "code": "OP17-040",
  "name": "Edward.Newgate",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 6,
  "power": 8000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 1 card.\n[Once Per Turn] When your Leader with a type including \"Rocks Pirates\" attacks or is attacked, you may trash 1 card from your hand to activate this effect. Your Leader gains +3000 power during this battle.",
  "imageUrl": "/api/onepiece/image/OP17-040"
 },
 "OP17-048": {
  "code": "OP17-048",
  "name": "Shiki",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 7,
  "power": 9000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [
   "rush_character"
  ],
  "effectText": "[Rush: Character]\n[When Attacking]/[On Your Opponent's Attack] [Once Per Turn] You may trash 1 cards with a type including \"Rocks Pirates\" from your hand: Give up to 1 of your opponent's Characters -3000 power during this turn.",
  "imageUrl": "/api/onepiece/image/OP17-048"
 },
 "OP14-049": {
  "code": "OP14-049",
  "name": "Jinbe",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 8,
  "power": 10000,
  "traits": [
   "Fish-Man",
   "The Seven Warlords of the Sea",
   "The Sun Pirates"
  ],
  "keywords": [],
  "effectText": "When a card is trashed from your hand by an effect, this Character gains [Rush] during this turn.[On Play] You may rest 2 of your DON!! cards: Draw 2 cards and return up to 1 Character with a cost of 7 or less to the owner's hand.",
  "imageUrl": "/api/onepiece/image/OP14-049"
 },
 "OP17-118": {
  "code": "OP17-118",
  "name": "Rocks.D.Xebec",
  "category": "character",
  "colors": [
   "Blue"
  ],
  "cost": 10,
  "power": 12000,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "If you only have Characters without a Counter, this card in your hand has a +2000 Counter.\n[On Play] Draw 1 card and play up to 2 {Rocks Pirates} type cards with different card names and a total cost of 9 or less from your hand.",
  "imageUrl": "/api/onepiece/image/OP17-118"
 },
 "OP17-055": {
  "code": "OP17-055",
  "name": "There's No Authority in the World That Lasts Forever!!!",
  "category": "event",
  "colors": [
   "Blue"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[Main] You may rest 1 of your DON!! cards: Up to 1 of your [Rocks.D.Xebec] gains [Unblockable] during this turn.\n\n[Counter] Up to 1 of your Leader with a type including \"Rocks Pirates\" or up to 1 of your Character with a type including \"Rocks Pirates\" gains +2000 power during this battle.",
  "counterEventPower": 2000,
  "counterEventTargetTraitIncludes": "Rocks Pirates",
  "imageUrl": "/api/onepiece/image/OP17-055"
 },
 "OP17-056": {
  "code": "OP17-056",
  "name": "Rocks Pirates",
  "category": "event",
  "colors": [
   "Blue"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Rocks Pirates"
  ],
  "keywords": [],
  "effectText": "[Main] You may rest 5 of your DON!! cards: Return up to 1 Character with a cost of 6 or less to the owner's hand.\n\n[Counter] Up to 1 of your Leader with a type including \"Rocks Pirates\" or up to 1 of your Characters with a type including \"Rocks Pirates\" gains +2000 power during this battle.",
  "counterEventPower": 2000,
  "counterEventTargetTraitIncludes": "Rocks Pirates",
  "imageUrl": "/api/onepiece/image/OP17-056"
 },
 "ST10-002": {
  "code": "ST10-002",
  "name": "Monkey.D.Luffy",
  "category": "leader",
  "colors": [
   "Purple",
   "Red"
  ],
  "cost": 0,
  "power": 6000,
  "life": 3,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[Activate:Main] [Once Per Turn] If you have 0 DON!! cards on your field or 8 or more DON!! cards on your field, add up to 1 DON!! card from your DON!! deck and set it as active.",
  "imageUrl": "/api/onepiece/image/ST10-002"
 },
 "EB04-002": {
  "code": "EB04-002",
  "name": "Jewelry Bonney",
  "category": "character",
  "colors": [
   "Red"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Bonney Pirates",
   "Egghead"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 4 cards from the top of your deck; reveal up to 1 {Egghead} or {Straw Hat Crew} type card other than [Jewelry Bonney] and add it to your hand. Then, place the rest at the bottom of your deck in any order.",
  "imageUrl": "/api/onepiece/image/EB04-002"
 },
 "OP01-016": {
  "code": "OP01-016",
  "name": "Nami",
  "category": "character",
  "colors": [
   "Red"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 5 cards from the top of your deck; reveal up to 1 \"Straw Hat Crew\" type Character card other than [Nami] and add it to your hand. Then, place the rest at the bottom of your deck in any order.  This card has been officially errata'd.",
  "imageUrl": "/api/onepiece/image/OP01-016"
 },
 "EB05-033": {
  "code": "EB05-033",
  "name": "Nico Robin",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 2000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] If your Leader has the {Straw Hat Crew} type and the number of DON!! cards on your field is at least 6 less than the number on your opponent's field, draw 3 cards and trash 2 cards from your hand. Then, add up to 4 DON!! cards as rested from your DON!! deck.",
  "imageUrl": "/api/onepiece/image/EB05-033"
 },
 "ST21-003": {
  "code": "ST21-003",
  "name": "Sanji",
  "category": "character",
  "colors": [
   "Red"
  ],
  "cost": 2,
  "power": 3000,
  "counter": 2000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Select up to 1 of your {Straw Hat Crew} type Characters with 6000 power or more. If the selected Character attacks during this turn, your opponent cannot activate [Blocker].",
  "imageUrl": "/api/onepiece/image/ST21-003"
 },
 "ST18-001": {
  "code": "ST18-001",
  "name": "Uso-Hachi",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 3,
  "power": 3000,
  "counter": 2000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] If you have 8 or more DON!! cards on your field, rest up to 1 of your opponent's Characters with a cost of 5 or less.",
  "imageUrl": "/api/onepiece/image/ST18-001"
 },
 "OP17-074": {
  "code": "OP17-074",
  "name": "Yamato",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 3,
  "power": 1000,
  "counter": 1000,
  "traits": [
   "Land of Wano"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.)\n[On Play] Add up to 1 DON!! card as rested from your DON!! deck.",
  "imageUrl": "/api/onepiece/image/OP17-074"
 },
 "OP05-067": {
  "code": "OP05-067",
  "name": "Zoro-Juurou",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 3,
  "power": 4000,
  "counter": 1000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[When Attacking] If you have 3 or less Life cards, add up to 1 DON!! card from your DON!! deck and set it as active.",
  "imageUrl": "/api/onepiece/image/OP05-067"
 },
 "EB01-061": {
  "code": "EB01-061",
  "name": "Mr.2.Bon.Kurei (Bentham)",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 4,
  "power": 1000,
  "counter": 1000,
  "traits": [
   "Former Baroque Works"
  ],
  "keywords": [],
  "effectText": "[On Play] Add up to 1 DON!! card from your DON!! deck and set it as active.[When Attacking] Select up to 1 of your opponent's Characters. This Character's base power becomes the same as the selected Character's power during this turn.",
  "imageUrl": "/api/onepiece/image/EB01-061"
 },
 "EB04-007": {
  "code": "EB04-007",
  "name": "Roronoa Zoro (EB04-007)",
  "category": "character",
  "colors": [
   "Red"
  ],
  "cost": 7,
  "power": 9000,
  "traits": [
   "Straw Hat Crew",
   "Egghead"
  ],
  "keywords": [],
  "effectText": "[On Play] Your Leader gains +2000 power until the end of your opponent's next End Phase.[Activate: Main] [Once Per Turn] If your opponent has a Character with 8000 power or more, this Character gains [Rush: Character] during this turn.",
  "imageUrl": "/api/onepiece/image/EB04-007"
 },
 "P-107": {
  "code": "P-107",
  "name": "Gol.D.Roger",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 8,
  "power": 10000,
  "traits": [
   "Roger Pirates",
   "King of the Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] If either you or your opponent has 10 DON!! cards on the field, your Leader gains +2000 power until the end of your opponent's next End Phase.",
  "imageUrl": "/api/onepiece/image/P-107"
 },
 "OP05-119": {
  "code": "OP05-119",
  "name": "Monkey.D.Luffy",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 10,
  "power": 12000,
  "traits": [
   "Straw Hat Crew",
   "The Four Emperors"
  ],
  "keywords": [],
  "effectText": "[On Play] DON!! -10: Place all of your Characters except this Character at the bottom of your deck in any order. Then, take an extra turn after this one. [Activate:Main][Once Per Turn] (1): Add up to 1 DON!! card from your DON!! deck and set it as active.",
  "imageUrl": "/api/onepiece/image/OP05-119"
 },
 "OP15-078": {
  "code": "OP15-078",
  "name": "Mamaragan",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "[Main] DON!! -2: Draw 1 card. Then, rest up to 1 of your opponent's Characters with 5000 power or less.\n[Counter] Up to 1 of your Leader or Character cards gains +1000 power during this battle. Then, if you have 6 or less DON!! cards on your field, draw 1 card.",
  "counterEventPower": 1000,
  "counterEventEffects": [
   {
    "type": "draw_if_don_at_most",
    "count": 1,
    "maxDon": 6
   }
  ],
  "imageUrl": "/api/onepiece/image/OP15-078"
 },
 "OP09-078": {
  "code": "OP09-078",
  "name": "Gum-Gum Giant",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 1,
  "power": 0,
  "traits": [
   "Straw Hat Crew",
   "The Four Emperors"
  ],
  "keywords": [],
  "effectText": "[Counter] DON!! -2, You may trash 1 card from your hand: If your Leader has the \"Straw Hat Crew\" type, up to 1 of your Leader or Character cards gains +4000 power during this battle. Then, draw 2 cards.",
  "counterEventPower": 4000,
  "counterEventDonMinus": 2,
  "counterEventEffects": [
   {
    "type": "trash_from_hand",
    "count": 1
   },
   {
    "type": "draw",
    "count": 2
   }
  ],
  "imageUrl": "/api/onepiece/image/OP09-078"
 },
 "ST31-005": {
  "code": "ST31-005",
  "name": "Thousand Sunny",
  "category": "stage",
  "colors": [
   "Red"
  ],
  "cost": 1,
  "power": 0,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 5 cards from the top of your deck; reveal up to 1 {Straw Hat Crew} type card and add it to your hand. Then, place the rest at the bottom of your deck in any order.[Activate: Main] You may rest this Stage: Give up to 1 rested DON!! card to 1 of your [Monkey.D.Luffy] cards.",
  "imageUrl": "/api/onepiece/image/ST31-005"
 },
 "OP18-021": {
  "code": "OP18-021",
  "name": "Franky",
  "category": "leader",
  "colors": [
   "Green",
   "Purple"
  ],
  "cost": 0,
  "power": 5000,
  "life": 4,
  "traits": [
   "Straw Hat Crew",
   "Water Seven",
   "The Franky Family"
  ],
  "keywords": [],
  "effectText": "All Stage cards in your hand have a +3000 Counter. [Activate:Main] [Once Per Turn] DON!! -1: Play up to 1 Stage card with a cost of 5 or less from your hand.",
  "imageUrl": "/api/onepiece/image/OP18-021"
 },
 "EB02-017": {
  "code": "EB02-017",
  "name": "Nami",
  "category": "character",
  "colors": [
   "Green"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Straw Hat Crew",
   "East Blue"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 5 cards from the top of your deck; reveal up to 1 \"Straw Hat Crew\" type card other than [Nami] and add it to your hand. Then, place the rest at the bottom of your deck in any order.",
  "imageUrl": "/api/onepiece/image/EB02-017"
 },
 "OP18-061": {
  "code": "OP18-061",
  "name": "Iceburg",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 2,
  "power": 0,
  "counter": 1000,
  "traits": [
   "Water Seven",
   "Galley-La Company"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 5 cards from the top of your deck; reveal up to a total of 2 Stage cards or {Water Seven} type cards and add them to your hand. Then, place the rest at the bottom of your deck in any order.",
  "imageUrl": "/api/onepiece/image/OP18-061"
 },
 "PRB02-005": {
  "code": "PRB02-005",
  "name": "Monkey.D.Luffy",
  "category": "character",
  "colors": [
   "Green"
  ],
  "cost": 4,
  "power": 5000,
  "counter": 1000,
  "traits": [
   "Straw Hat Crew",
   "Supernovas"
  ],
  "keywords": [],
  "effectText": "[Your Turn] [On Play] If your Leader is multicolored and your opponent has 7 or less DON!! cards on their field, your opponent rests 1 of their active DON!! cards at the start of their next Main Phase.",
  "imageUrl": "/api/onepiece/image/PRB02-005"
 },
 "OP18-027": {
  "code": "OP18-027",
  "name": "Zoro & Sogeking",
  "category": "character",
  "colors": [
   "Green"
  ],
  "cost": 5,
  "power": 6000,
  "traits": [
   "Straw Hat Crew",
   "Water Seven",
   "Sniper Island"
  ],
  "keywords": [],
  "effectText": "[Opponent's Turn] The base power of your active [Monkey.D.Luffy] Leader with 3 or more DON!! cards given becomes 7000.\n[On Play] Set up to 2 of your DON!! cards as active. Then, up to 1 of your opponent's Characters with a cost of 6 or less cannot be rested until the end of your opponent's next End Phase.",
  "imageUrl": "/api/onepiece/image/OP18-027"
 },
 "EB02-035": {
  "code": "EB02-035",
  "name": "Sanji & Pudding",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 7000,
  "traits": [
   "Straw Hat Crew",
   "Big Mom Pirates"
  ],
  "keywords": [],
  "effectText": "[Your Turn] [Once Per Turn] When 2 or more DON!! cards on your field are returned to your DON!! deck, add up to 1 DON!! card from your DON!! deck and set it as active.[On Play] If the number of DON!! cards on your field is equal to or less than the number on your opponent's field, draw 1 card.",
  "imageUrl": "/api/onepiece/image/EB02-035"
 },
 "OP18-072": {
  "code": "OP18-072",
  "name": "The Franky Family",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 6000,
  "counter": 1000,
  "traits": [
   "Water Seven",
   "The Franky Family"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker]\n[Activate: Main] [Once Per Turn] You may K.O. 1 of your Stages with a cost of 5 or less: If this Character was played on this turn, give up to 1 of your opponent's Characters -3000 power during this turn.",
  "imageUrl": "/api/onepiece/image/OP18-072"
 },
 "OP18-034": {
  "code": "OP18-034",
  "name": "Franky",
  "category": "character",
  "colors": [
   "Green"
  ],
  "cost": 6,
  "power": 7000,
  "traits": [
   "Straw Hat Crew",
   "Water Seven",
   "The Franky Family"
  ],
  "keywords": [],
  "effectText": "[On Play] Play up to 1 {The Franky Family} or {Straw Hat Crew} type card with a cost of 5 or less from your hand. Then, if you have a Stage with a cost of 5 or more, rest up to 1 of your opponent's Characters with a cost of 6 or less.",
  "imageUrl": "/api/onepiece/image/OP18-034"
 },
 "EB02-061": {
  "code": "EB02-061",
  "name": "Monkey.D.Luffy",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 6,
  "power": 7000,
  "traits": [
   "Straw Hat Crew",
   "Water Seven"
  ],
  "keywords": [],
  "effectText": "If your Leader is multicolored and your opponent has 5 or more DON!! cards on their field, this Character gains [Rush].[When Attacking] [Once Per Turn] You may return 2 of your active DON!! cards to your DON!! deck: Set this Character as active. Then, add 1 card from the top of your Life cards to your hand.",
  "imageUrl": "/api/onepiece/image/EB02-061"
 },
 "OP18-038": {
  "code": "OP18-038",
  "name": "Shoot Down That Flag.",
  "category": "event",
  "colors": [
   "Green"
  ],
  "cost": 1,
  "power": 0,
  "traits": [
   "Straw Hat Crew",
   "Water Seven"
  ],
  "keywords": [],
  "effectText": "[Main] Look at 5 cards from the top of your deck; reveal up to 1 [Sogeking] or {Straw Hat Crew} type card and add it to your hand. Then, place the rest at the bottom of your deck in any order.\n[Trigger] Draw 1 card.",
  "triggerText": "[Trigger] Draw 1 card.",
  "imageUrl": "/api/onepiece/image/OP18-038"
 },
 "OP18-075": {
  "code": "OP18-075",
  "name": "Thousand Sunny",
  "category": "stage",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 0,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 1 card, then add up to 1 DON!! card as rested from your DON!! deck.\n[Activate: Main] DON!! -2, you may rest this Stage: Set up to 1 of your {Straw Hat Crew} type Characters with 7000 power or less as active.",
  "imageUrl": "/api/onepiece/image/OP18-075"
 },
 "OP18-076": {
  "code": "OP18-076",
  "name": "Shark Submerge 3",
  "category": "stage",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 0,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 1 card, then add up to 1 DON!! card as rested from your DON!! deck.\n[On Your Opponent's Attack] You may rest this Stage: Your Leader with 5000 power or less and up to 2 of your Characters gain +1000 power during this turn.",
  "imageUrl": "/api/onepiece/image/OP18-076"
 },
 "OP18-077": {
  "code": "OP18-077",
  "name": "White Hobby Horse 1",
  "category": "stage",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 0,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 1 card, then add up to 1 DON!! card as rested from your DON!! deck.\n[Activate:Main] You may rest this Stage: Up to 1 of your {Straw Hat Crew} type Characters gains [Rush: Character] during this turn.",
  "imageUrl": "/api/onepiece/image/OP18-077"
 },
 "OP18-078": {
  "code": "OP18-078",
  "name": "Mini-Merry",
  "category": "stage",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 0,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [],
  "effectText": "[On Play] Draw 1 card, then add up to 1 DON!! card as rested from your DON!! deck.\n[Activate: Main] You may rest this Stage: Give up to a total of 4 of your Leader or Characters 1 rested DON!! Card each.",
  "imageUrl": "/api/onepiece/image/OP18-078"
 },
 "OP15-058": {
  "code": "OP15-058",
  "name": "Enel",
  "category": "leader",
  "colors": [
   "Purple"
  ],
  "cost": 0,
  "power": 5000,
  "life": 5,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "Under the rules of this game, your DON!! deck consists of 6 cards.\n[Activate: Main] [Once Per Turn] If it is your second turn or later, add up to 1 DON!! card from your DON!! deck and set it as active, and add up to 4 additional DON!! cards and rest them. Then, give up to 4 rested DON!! cards to 1 of your Characters.",
  "imageUrl": "/api/onepiece/image/OP15-058"
 },
 "OP12-071": {
  "code": "OP12-071",
  "name": "Charlotte Pudding",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Big Mom Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] Look at 4 cards from the top of your deck; reveal up to 1 [Sanji] or Event card and add it to your hand. Then, place the rest at the bottom of your deck in any order.",
  "imageUrl": "/api/onepiece/image/OP12-071"
 },
 "OP15-061": {
  "code": "OP15-061",
  "name": "Ohm",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Sky Island",
   "Vassals"
  ],
  "keywords": [],
  "effectText": "[On Play] DON!! -1: Draw 1 card.\n[When Attacking] If you have 6 or less DON!! cards on your field, give up to 1 of your opponent's Characters -1000 power during this turn.",
  "imageUrl": "/api/onepiece/image/OP15-061"
 },
 "OP15-066": {
  "code": "OP15-066",
  "name": "Satori",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Sky Island",
   "Vassals"
  ],
  "keywords": [],
  "effectText": "[On Play] DON!! -1: Draw 1 card.\n[When Attacking] If you have 6 or less DON!! cards on your field, look at 2 cards from the top of your deck and place them at the top or bottom of your deck in any order.",
  "imageUrl": "/api/onepiece/image/OP15-066"
 },
 "OP15-067": {
  "code": "OP15-067",
  "name": "Shura",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 1,
  "power": 2000,
  "counter": 1000,
  "traits": [
   "Sky Island",
   "Vassals"
  ],
  "keywords": [],
  "effectText": "If you have 6 or less DON!! cards on your field, this Character gains [Rush].\n(This card can attack on the turn in which it is played.)\n[On Play] DON!! -1: Draw 1 card.",
  "imageUrl": "/api/onepiece/image/OP15-067"
 },
 "OP09-072": {
  "code": "OP09-072",
  "name": "Franky",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 4,
  "power": 5000,
  "counter": 1000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.)\n[On Play] DON!! -2, You may trash 1 card from your hand: Draw 2 cards.",
  "imageUrl": "/api/onepiece/image/OP09-072"
 },
 "ST10-010": {
  "code": "ST10-010",
  "name": "Trafalgar Law",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 4,
  "power": 5000,
  "counter": 1000,
  "traits": [
   "Heart Pirates"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.) [On Play] DON!! -1 (You may return the specified number of DON!! cards from your field to your DON!! deck.): If your opponent has 7 or more cards in their hand, trash 2 cards from your opponent's hand.",
  "imageUrl": "/api/onepiece/image/ST10-010"
 },
 "OP10-067": {
  "code": "OP10-067",
  "name": "Senor Pink",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 5,
  "power": 6000,
  "traits": [
   "Donquixote Pirates"
  ],
  "keywords": [],
  "effectText": "[On Play] DON!! -1 (You may return the specified number of DON!! cards from your field to your DON!! deck.): Add up to 1 purple Event with a cost of 5 or less from your trash to your hand. Then, set up to 1 of your DON!! cards as active.",
  "imageUrl": "/api/onepiece/image/OP10-067"
 },
 "OP15-118": {
  "code": "OP15-118",
  "name": "Enel (OP15-118)",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 6,
  "power": 8000,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "If you have 6 or less DON!! cards on your field, this Character cannot be removed from the field by your opponent's effects and gains +2000 power.\n[On Play] DON!! -1: Look at 5 cards from the top of your deck and add up to 1 card to your hand. Then, place the rest at the bottom of your deck in any order, and trash 1 card from your hand.",
  "imageUrl": "/api/onepiece/image/OP15-118"
 },
 "OP07-064": {
  "code": "OP07-064",
  "name": "Sanji",
  "category": "character",
  "colors": [
   "Purple"
  ],
  "cost": 6,
  "power": 6000,
  "counter": 2000,
  "traits": [
   "Straw Hat Crew"
  ],
  "keywords": [
   "blocker"
  ],
  "effectText": "If the number of DON!! cards on your field is at least 2 less than the number on your opponent's field, give this card in your hand -3 cost. [Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.)",
  "imageUrl": "/api/onepiece/image/OP07-064"
 },
 "OP15-074": {
  "code": "OP15-074",
  "name": "Varie",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "[Main] DON!! -1: If your Leader is [Enel], draw 1 card. Then, up to 1 of your Characters gains +2 cost until the end of your opponent's next End Phase. [Counter] Up to 1 of your [Enel] cards gains +2000 power during this battle.",
  "counterEventPower": 2000,
  "counterEventTargetName": "Enel",
  "imageUrl": "/api/onepiece/image/OP15-074"
 },
 "OP15-075": {
  "code": "OP15-075",
  "name": "El Thor",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "[Main] DON!! -1: If your Leader is [Enel], up to 1 of your Leader or Character cards gains +1000 power during this turn. Then, K.O. up to 1 of your opponent's Characters with 3000 power or less.\n[Counter] Up to 1 of your [Enel] cards gains +2000 power during this battle.",
  "counterEventPower": 2000,
  "counterEventTargetName": "Enel",
  "imageUrl": "/api/onepiece/image/OP15-075"
 },
 "OP15-076": {
  "code": "OP15-076",
  "name": "Lightning Beast Kiten",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "[Main] DON!! -1: If your Leader is [Enel], draw 1 card. Then, give up to 1 of your opponent's Characters -1000 power during this turn.\n[Counter] Up to 1 of your [Enel] cards gains +2000 power during this battle.",
  "counterEventPower": 2000,
  "counterEventTargetName": "Enel",
  "imageUrl": "/api/onepiece/image/OP15-076"
 },
 "OP15-077": {
  "code": "OP15-077",
  "name": "Lightning Dragon",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 0,
  "power": 0,
  "traits": [
   "Sky Island"
  ],
  "keywords": [],
  "effectText": "[Main] DON!! -1: Draw 1 card. Then, up to 1 of your opponent's rested Characters with 6000 power or less will not become active in your opponent's next Refresh Phase.",
  "imageUrl": "/api/onepiece/image/OP15-077"
 },
 "OP05-077": {
  "code": "OP05-077",
  "name": "Gamma Knife",
  "category": "event",
  "colors": [
   "Purple"
  ],
  "cost": 2,
  "power": 0,
  "traits": [
   "Heart Pirates"
  ],
  "keywords": [],
  "effectText": "[Main] DON!! -1 (You may return the specified number of DON!! cards from your field to your DON!! deck.): Give up to 1 of your opponent's Characters -5000 power during this turn. [Trigger] Add up to 1 DON!! card from your DON!! deck and set it as active.",
  "triggerText": "[Trigger] Add up to 1 DON!! card from your DON!! deck and set it as active.",
  "imageUrl": "/api/onepiece/image/OP05-077"
 }
};

function buildMetaDeck(params: {
  id: string;
  name: string;
  archetype: string;
  description: string;
  source: string;
  sourceLabel: string;
  leaderCode: string;
  cards: Array<[number, string]>;
}): OpSavedDeck {
  const definitions: Record<string, OpCardDefinition> = {
    [params.leaderCode]: OP_META_DEFINITIONS[params.leaderCode],
  };
  const entries = params.cards.map(([quantity, code]) => {
    definitions[code] = OP_META_DEFINITIONS[code];
    return { code, quantity };
  });
  return {
    id: params.id,
    name: params.name,
    archetype: params.archetype,
    description: params.description,
    isStarter: false,
    isBuiltin: true,
    source: params.source,
    sourceLabel: params.sourceLabel,
    leaderCode: params.leaderCode,
    entries,
    definitions,
    updatedAt: 0,
  };
}

export const OP_META_DECKS: OpSavedDeck[] = [
  buildMetaDeck({
   "id": "op-meta-buggy",
   "name": "Buggy — Cross Guild (Azul)",
   "archetype": "Tier 1 · Cross Guild",
   "description": "Meta OP-18: Líder Buggy trapaceia Characters {Cross Guild} caros virando 5 DON!! e descartando 1. Lista vencedora 6-0 da ChinoizeCup #150 (16/12/2026, prootipie).",
   "source": "https://www.optcgmeta.com/decks/gg-dc2a5aeb/",
   "sourceLabel": "ChinoizeCup #150 · 16/12/2026 · prootipie (1º, 6-0)",
   "leaderCode": "OP09-042",
   "cards": [
    [
     4,
     "OP09-056"
    ],
    [
     2,
     "OP18-047"
    ],
    [
     4,
     "OP18-051"
    ],
    [
     4,
     "EB05-021"
    ],
    [
     1,
     "EB05-028"
    ],
    [
     4,
     "ST25-002"
    ],
    [
     4,
     "ST25-005"
    ],
    [
     4,
     "OP16-056"
    ],
    [
     1,
     "OP12-049"
    ],
    [
     4,
     "OP09-048"
    ],
    [
     4,
     "ST25-003"
    ],
    [
     3,
     "OP09-051"
    ],
    [
     4,
     "OP09-057"
    ],
    [
     3,
     "OP16-058"
    ],
    [
     4,
     "OP09-060"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "op-meta-rocks",
   "name": "Rocks.D.Xebec — Rocks Pirates (Azul)",
   "archetype": "Tier 1 · Rocks Pirates",
   "description": "Meta OP-18: mão enorme ao atacar com o Líder e finisher Xebec custo 10 jogando dois Rocks Pirates. Lista vencedora do Utrecht Regional (05–06/12/2026, Buri_Burinsson).",
   "source": "https://www.optcgmeta.com/decks/gg-e3cd8769/",
   "sourceLabel": "Utrecht Regional · 05–06/12/2026 · Buri_Burinsson (1º)",
   "leaderCode": "OP17-039",
   "cards": [
    [
     3,
     "OP08-051"
    ],
    [
     3,
     "OP17-050"
    ],
    [
     4,
     "OP17-045"
    ],
    [
     4,
     "OP17-052"
    ],
    [
     4,
     "OP17-054"
    ],
    [
     4,
     "OP17-046"
    ],
    [
     3,
     "OP17-042"
    ],
    [
     4,
     "OP17-049"
    ],
    [
     4,
     "OP17-040"
    ],
    [
     4,
     "OP17-048"
    ],
    [
     1,
     "OP14-049"
    ],
    [
     4,
     "OP17-118"
    ],
    [
     4,
     "OP17-055"
    ],
    [
     4,
     "OP17-056"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "op-meta-luffy-st10",
   "name": "Monkey.D.Luffy ST10 — Turno Extra (Vermelho/Roxo)",
   "archetype": "Tier 1 · DON!! ramp / turno extra",
   "description": "Meta OP-18: rampa DON!! até 10, joga o Luffy custo 10, devolve os 10 DON!! e joga um turno extra. Lista 3º lugar da ChinoizeCup #153 (23/12/2026, RubenTR).",
   "source": "https://optcgdeckbuilder.com/guides/deck-guides/red-purple-luffy-st10",
   "sourceLabel": "ChinoizeCup #153 · 23/12/2026 · RubenTR (3º, 6-1)",
   "leaderCode": "ST10-002",
   "cards": [
    [
     4,
     "EB04-002"
    ],
    [
     4,
     "OP01-016"
    ],
    [
     4,
     "EB05-033"
    ],
    [
     2,
     "ST21-003"
    ],
    [
     3,
     "ST18-001"
    ],
    [
     4,
     "OP17-074"
    ],
    [
     3,
     "OP05-067"
    ],
    [
     4,
     "EB01-061"
    ],
    [
     4,
     "EB04-007"
    ],
    [
     3,
     "P-107"
    ],
    [
     4,
     "OP05-119"
    ],
    [
     4,
     "OP15-078"
    ],
    [
     3,
     "OP09-078"
    ],
    [
     4,
     "ST31-005"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "op-meta-franky",
   "name": "Franky — Stages (Verde/Roxo)",
   "archetype": "Tier 2 · Stages",
   "description": "Meta OP-18: Stages na mão têm +3000 de Counter e o Líder joga Stage custo ≤ 5 com DON!! -1. Lista vencedora do Utrecht Treasure Cup (06/12/2026, Olli-Baba).",
   "source": "https://www.optcgmeta.com/articles/2026-12-11-franky-op18-021-deck-guide/",
   "sourceLabel": "Utrecht Treasure Cup · 06/12/2026 · Olli-Baba (1º)",
   "leaderCode": "OP18-021",
   "cards": [
    [
     4,
     "EB02-017"
    ],
    [
     4,
     "OP18-061"
    ],
    [
     3,
     "PRB02-005"
    ],
    [
     4,
     "OP18-027"
    ],
    [
     3,
     "EB02-035"
    ],
    [
     2,
     "OP18-072"
    ],
    [
     4,
     "OP18-034"
    ],
    [
     2,
     "EB02-061"
    ],
    [
     4,
     "OP15-078"
    ],
    [
     3,
     "OP09-078"
    ],
    [
     4,
     "OP18-038"
    ],
    [
     4,
     "OP18-075"
    ],
    [
     4,
     "OP18-076"
    ],
    [
     2,
     "OP18-077"
    ],
    [
     3,
     "OP18-078"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "op-meta-enel",
   "name": "Enel — Controle de 6 DON!! (Roxo)",
   "archetype": "Tier 2 · controle / 6 DON!!",
   "description": "Meta OP-18: DON!! deck de só 6 cartas, repõe DON!! do 2º turno em diante e controla com 23 Events. Lista vencedora 7-0 da ChinoizeCup #154 (28/12/2026, izidab).",
   "source": "https://www.optcgmeta.com/decks/lt-b97ac3bb-1/",
   "sourceLabel": "ChinoizeCup #154 · 28/12/2026 · izidab (1º, 7-0)",
   "leaderCode": "OP15-058",
   "cards": [
    [
     4,
     "OP12-071"
    ],
    [
     4,
     "OP15-061"
    ],
    [
     4,
     "OP15-066"
    ],
    [
     4,
     "OP15-067"
    ],
    [
     2,
     "OP09-072"
    ],
    [
     3,
     "ST10-010"
    ],
    [
     1,
     "OP10-067"
    ],
    [
     4,
     "OP15-118"
    ],
    [
     1,
     "OP07-064"
    ],
    [
     4,
     "OP15-074"
    ],
    [
     4,
     "OP15-075"
    ],
    [
     4,
     "OP15-076"
    ],
    [
     4,
     "OP15-077"
    ],
    [
     4,
     "OP15-078"
    ],
    [
     3,
     "OP05-077"
    ]
   ]
  }),
];

export function getOpMetaDeckById(id: string): OpSavedDeck | undefined {
  return OP_META_DECKS.find((d) => d.id === id);
}
