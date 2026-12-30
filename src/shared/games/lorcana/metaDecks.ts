import type { LorcanaCardDefinition, LorcanaSavedDeck } from './types.ts';

/**
 * Os 5 decks do meta Core Constructed (tier list de dezembro/2026),
 * transcritos de listas reais de torneio — substituem os starter decks
 * como decks principais do Lorcana, no padrão Gundam/One Piece. Dados
 * auditados contra a Lorcast API em 30/12/2026 (fixture em
 * __tests__/lorcastFixture.json): nome completo, tinta, custo, inkable,
 * força/vontade, lore, keywords, tipo, classificações e impressão legal
 * nos sets 9-14 (Core Constructed vigente; carta antiga reimpressa em
 * set 9+ continua legal). Efeitos estruturados em effects.ts
 * (LORCANA_META_EFFECTS); inertes/parciais documentados em
 * LORCANA_INERT_EFFECTS. Nenhuma lista usa a banida My Adventure Book.
 */
const LORCANA_META_DEFINITIONS: Record<string, LorcanaCardDefinition> = {
 "lor-aladdin-doing-his-part": {
  "id": "lor-aladdin-doing-his-part",
  "name": "Aladdin",
  "version": "Doing His Part",
  "fullName": "Aladdin - Doing His Part",
  "ink": "Emerald",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero"
  ],
  "strength": 3,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "CLEAR IT OUT When you play this character, you may pay 1 {I} to banish chosen item.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_2314c23496b5405fa7a7630d604c9d62.avif?1783188814",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_2314c23496b5405fa7a7630d604c9d62.avif?1783188814",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_2314c23496b5405fa7a7630d604c9d62.avif?1783188814",
   "large": "https://cards.lorcast.io/card/digital/large/crd_2314c23496b5405fa7a7630d604c9d62.avif?1783188814"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "85"
 },
 "lor-angel-experiment-624": {
  "id": "lor-angel-experiment-624",
  "name": "Angel",
  "version": "Experiment 624",
  "fullName": "Angel - Experiment 624",
  "ink": "Steel",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Alien"
  ],
  "strength": 3,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "UNTOUCHABLE While you have no cards in your hand, this character gains Resist +2. (Damage dealt to them is reduced by 2.)\nGOOD AIM Once during your turn, you may choose and discard a card to deal 2 damage to chosen character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_e4d3bcc244e44eefae088a4970acffc5.avif?1770260055",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_e4d3bcc244e44eefae088a4970acffc5.avif?1770260055",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_e4d3bcc244e44eefae088a4970acffc5.avif?1770260055",
   "large": "https://cards.lorcast.io/card/digital/large/crd_e4d3bcc244e44eefae088a4970acffc5.avif?1770260055"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "191"
 },
 "lor-angela-night-warrior": {
  "id": "lor-angela-night-warrior",
  "name": "Angela",
  "version": "Night Warrior",
  "fullName": "Angela - Night Warrior",
  "ink": "Steel",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Ally",
   "Gargoyle"
  ],
  "strength": 2,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "SHADOW POWER When you play this character, you may give chosen character Challenger +2 and Resist +2 until the start of your next turn. (They get +2 {S} while challenging. Damage dealt to them is reduced by 2.)\nETERNAL NIGHT Your Gargoyle characters lose the Stone by Day ability.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_d0248ffc9fe545b68653691286a005c6.avif?1770260037",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_d0248ffc9fe545b68653691286a005c6.avif?1770260037",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_d0248ffc9fe545b68653691286a005c6.avif?1770260037",
   "large": "https://cards.lorcast.io/card/digital/large/crd_d0248ffc9fe545b68653691286a005c6.avif?1770260037"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "187"
 },
 "lor-bobby-zimuruski-spray-cheese-kid": {
  "id": "lor-bobby-zimuruski-spray-cheese-kid",
  "name": "Bobby Zimuruski",
  "version": "Spray Cheese Kid",
  "fullName": "Bobby Zimuruski - Spray Cheese Kid",
  "ink": "Emerald",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 1,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "SO CHEESY When you play this character, you may draw a card, then choose and discard a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_912d9241d6084800bd0168df05d52bc3.avif?1755540599",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_912d9241d6084800bd0168df05d52bc3.avif?1755540599",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_912d9241d6084800bd0168df05d52bc3.avif?1755540599",
   "large": "https://cards.lorcast.io/card/digital/large/crd_912d9241d6084800bd0168df05d52bc3.avif?1755540599"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "78"
 },
 "lor-elinor-renowned-diplomat": {
  "id": "lor-elinor-renowned-diplomat",
  "name": "Elinor",
  "version": "Renowned Diplomat",
  "fullName": "Elinor - Renowned Diplomat",
  "ink": "Emerald",
  "inkable": false,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Mentor",
   "Queen"
  ],
  "strength": 3,
  "willpower": 4,
  "lore": 1,
  "keywords": [],
  "text": "COORDINATED EFFORTS At the end of your turn, if you have 3 or more exerted characters in play, deal 1 damage to chosen opposing character, gain 1 lore, and draw a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_5d81f75d900f4ec4b6868519fc9c557e.avif?1777687496",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_5d81f75d900f4ec4b6868519fc9c557e.avif?1777687496",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_5d81f75d900f4ec4b6868519fc9c557e.avif?1777687496",
   "large": "https://cards.lorcast.io/card/digital/large/crd_5d81f75d900f4ec4b6868519fc9c557e.avif?1777687496"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "86"
 },
 "lor-flash-efficient-clerk": {
  "id": "lor-flash-efficient-clerk",
  "name": "Flash",
  "version": "Efficient Clerk",
  "fullName": "Flash - Efficient Clerk",
  "ink": "Steel",
  "inkable": false,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 3,
  "willpower": 2,
  "lore": 2,
  "keywords": [
   "resist"
  ],
  "keywordValues": {
   "resist": 1
  },
  "text": "Resist +1 (Damage dealt to this character is reduced by 1.)\nTAKE . . . YOUR . . . TIME All characters lose Rush and can't gain Rush.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_9c9c93aa9ff74b5087878c605929edaf.avif?1790886878",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_9c9c93aa9ff74b5087878c605929edaf.avif?1790886878",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_9c9c93aa9ff74b5087878c605929edaf.avif?1790886878",
   "large": "https://cards.lorcast.io/card/digital/large/crd_9c9c93aa9ff74b5087878c605929edaf.avif?1790886878"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "171"
 },
 "lor-francine-eyeing-the-evidence": {
  "id": "lor-francine-eyeing-the-evidence",
  "name": "Francine",
  "version": "Eyeing the Evidence",
  "fullName": "Francine - Eyeing the Evidence",
  "ink": "Steel",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Detective"
  ],
  "strength": 4,
  "willpower": 3,
  "lore": 1,
  "keywords": [
   "resist"
  ],
  "keywordValues": {
   "resist": 1
  },
  "text": "Resist +1 (Damage dealt to this character is reduced by 1.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_3a814a78339d4df290966005abc1a5e4.avif?1761764756",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_3a814a78339d4df290966005abc1a5e4.avif?1761764756",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_3a814a78339d4df290966005abc1a5e4.avif?1761764756",
   "large": "https://cards.lorcast.io/card/digital/large/crd_3a814a78339d4df290966005abc1a5e4.avif?1761764756"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "176"
 },
 "lor-gaetan-moliere-clever-burrower": {
  "id": "lor-gaetan-moliere-clever-burrower",
  "name": "Gaetan Moliere",
  "version": "Clever Burrower",
  "fullName": "Gaetan Moliere - Clever Burrower",
  "ink": "Emerald",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 2,
  "willpower": 5,
  "lore": 1,
  "keywords": [
   "evasive"
  ],
  "text": "Evasive (Only characters with Evasive can challenge this character.)\nUNEARTH Whenever this character quests, you may draw 2 cards, then choose and discard 2 cards.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_29ffb2df930744e7ba00db79014e59be.avif?1777687473",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_29ffb2df930744e7ba00db79014e59be.avif?1777687473",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_29ffb2df930744e7ba00db79014e59be.avif?1777687473",
   "large": "https://cards.lorcast.io/card/digital/large/crd_29ffb2df930744e7ba00db79014e59be.avif?1777687473"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "80"
 },
 "lor-max-goof-rebellious-teen": {
  "id": "lor-max-goof-rebellious-teen",
  "name": "Max Goof",
  "version": "Rebellious Teen",
  "fullName": "Max Goof - Rebellious Teen",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "PERSONAL SOUNDTRACK When you play this character, you may pay 1 {I} to return a song card with cost 3 or less from your discard to your hand.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_0599c55386a649bb9af21a906ed52db5.avif?1755540585",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_0599c55386a649bb9af21a906ed52db5.avif?1755540585",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_0599c55386a649bb9af21a906ed52db5.avif?1755540585",
   "large": "https://cards.lorcast.io/card/digital/large/crd_0599c55386a649bb9af21a906ed52db5.avif?1755540585"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "75"
 },
 "lor-mushu-stealthy-dragon": {
  "id": "lor-mushu-stealthy-dragon",
  "name": "Mushu",
  "version": "Stealthy Dragon",
  "fullName": "Mushu - Stealthy Dragon",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Dragon"
  ],
  "strength": 3,
  "willpower": 2,
  "lore": 1,
  "keywords": [
   "evasive"
  ],
  "text": "Evasive (Only characters with Evasive can challenge this character.)\nTIP THE SCALES Whenever this character quests, if an opponent has more cards in their hand than you, you may draw a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_bf600b734e644e82ab7a90529c6f0cb8.avif?1783188871",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_bf600b734e644e82ab7a90529c6f0cb8.avif?1783188871",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_bf600b734e644e82ab7a90529c6f0cb8.avif?1783188871",
   "large": "https://cards.lorcast.io/card/digital/large/crd_bf600b734e644e82ab7a90529c6f0cb8.avif?1783188871"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "97"
 },
 "lor-paradise-falls-exotic-destination": {
  "id": "lor-paradise-falls-exotic-destination",
  "name": "Paradise Falls",
  "version": "Exotic Destination",
  "fullName": "Paradise Falls - Exotic Destination",
  "ink": "Emerald",
  "inkable": true,
  "cost": 4,
  "type": "Location",
  "classifications": [],
  "willpower": 7,
  "lore": 1,
  "moveCost": 2,
  "keywords": [],
  "text": "QUITE A SIGHT While you have a character here, this location gets +3 {L}.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_a9b0f6a6854647f3b7899e37a4975368.avif?1783188923",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_a9b0f6a6854647f3b7899e37a4975368.avif?1783188923",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_a9b0f6a6854647f3b7899e37a4975368.avif?1783188923",
   "large": "https://cards.lorcast.io/card/digital/large/crd_a9b0f6a6854647f3b7899e37a4975368.avif?1783188923"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "108"
 },
 "lor-pegasus-gift-for-hercules": {
  "id": "lor-pegasus-gift-for-hercules",
  "name": "Pegasus",
  "version": "Gift for Hercules",
  "fullName": "Pegasus - Gift for Hercules",
  "ink": "Emerald",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 1,
  "willpower": 1,
  "lore": 1,
  "keywords": [
   "evasive"
  ],
  "text": "Evasive (Only characters with Evasive can challenge this character.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_388d508eecb242879b9cbac8272cdd27.avif?1755823402",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_388d508eecb242879b9cbac8272cdd27.avif?1755823402",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_388d508eecb242879b9cbac8272cdd27.avif?1755823402",
   "large": "https://cards.lorcast.io/card/digital/large/crd_388d508eecb242879b9cbac8272cdd27.avif?1755823402"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "84"
 },
 "lor-strength-of-a-raging-fire": {
  "id": "lor-strength-of-a-raging-fire",
  "name": "Strength of a Raging Fire",
  "fullName": "Strength of a Raging Fire",
  "ink": "Steel",
  "inkable": true,
  "cost": 3,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 3 or more can {E} to sing this song for free.)\nDeal damage to chosen character equal to the number of characters you have in play.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_0f4ad89d1f5348b0ae5b8d6010dc70d9.avif?1755541425",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_0f4ad89d1f5348b0ae5b8d6010dc70d9.avif?1755541425",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_0f4ad89d1f5348b0ae5b8d6010dc70d9.avif?1755541425",
   "large": "https://cards.lorcast.io/card/digital/large/crd_0f4ad89d1f5348b0ae5b8d6010dc70d9.avif?1755541425"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "201"
 },
 "lor-tod-all-alone": {
  "id": "lor-tod-all-alone",
  "name": "Tod",
  "version": "All Alone",
  "fullName": "Tod - All Alone",
  "ink": "Emerald",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_fdbc7b03d5194e2cb2c407273f96e01a.avif?1770259590",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_fdbc7b03d5194e2cb2c407273f96e01a.avif?1770259590",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_fdbc7b03d5194e2cb2c407273f96e01a.avif?1770259590",
   "large": "https://cards.lorcast.io/card/digital/large/crd_fdbc7b03d5194e2cb2c407273f96e01a.avif?1770259590"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "87"
 },
 "lor-touch-the-sky": {
  "id": "lor-touch-the-sky",
  "name": "Touch the Sky",
  "fullName": "Touch the Sky",
  "ink": "Steel",
  "inkable": true,
  "cost": 2,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 2 or more can {E} to sing this song for free.)\nMove a character of yours to a location for free. Then, draw cards equal to that location's {L}.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_0b20b27507194e779b1e9d043d19e5de.avif?1777687930",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_0b20b27507194e779b1e9d043d19e5de.avif?1777687930",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_0b20b27507194e779b1e9d043d19e5de.avif?1777687930",
   "large": "https://cards.lorcast.io/card/digital/large/crd_0b20b27507194e779b1e9d043d19e5de.avif?1777687930"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "199"
 },
 "lor-ursula-deceiver": {
  "id": "lor-ursula-deceiver",
  "name": "Ursula",
  "version": "Deceiver",
  "fullName": "Ursula - Deceiver",
  "ink": "Emerald",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Villain",
   "Sorcerer"
  ],
  "strength": 1,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "YOU'LL NEVER EVEN MISS IT When you play this character, chosen opponent reveals their hand and discards a song card of your choice.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_af9ce05b294a4ecdb8e7401fff74a992.avif?1755823427",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_af9ce05b294a4ecdb8e7401fff74a992.avif?1755823427",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_af9ce05b294a4ecdb8e7401fff74a992.avif?1755823427",
   "large": "https://cards.lorcast.io/card/digital/large/crd_af9ce05b294a4ecdb8e7401fff74a992.avif?1755823427"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "90"
 },
 "lor-vixey-forest-friend": {
  "id": "lor-vixey-forest-friend",
  "name": "Vixey",
  "version": "Forest Friend",
  "fullName": "Vixey - Forest Friend",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 1,
  "willpower": 3,
  "lore": 2,
  "keywords": [
   "evasive"
  ],
  "text": "SHOWIN' UP If you have a character named Tod in play, you pay 1 {I} less to play this character.\nEvasive (Only characters with Evasive can challenge this character.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_6edf9f351f6d4d8ea588fbbdbf8ed253.avif?1770259586",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_6edf9f351f6d4d8ea588fbbdbf8ed253.avif?1770259586",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_6edf9f351f6d4d8ea588fbbdbf8ed253.avif?1770259586",
   "large": "https://cards.lorcast.io/card/digital/large/crd_6edf9f351f6d4d8ea588fbbdbf8ed253.avif?1770259586"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "86"
 },
 "lor-white-rabbit-late-again": {
  "id": "lor-white-rabbit-late-again",
  "name": "White Rabbit",
  "version": "Late Again",
  "fullName": "White Rabbit - Late Again",
  "ink": "Emerald",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [
   "evasive"
  ],
  "text": "UNDERDOG If this is your first turn and you're not the first player, you pay 1 {I} less to play this character.\nEvasive (Only characters with Evasive can challenge this character.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_a8878d5ac3ea4ff7bfacb512552943cc.avif?1770259599",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_a8878d5ac3ea4ff7bfacb512552943cc.avif?1770259599",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_a8878d5ac3ea4ff7bfacb512552943cc.avif?1770259599",
   "large": "https://cards.lorcast.io/card/digital/large/crd_a8878d5ac3ea4ff7bfacb512552943cc.avif?1770259599"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "89"
 },
 "lor-woolter-jesse-bellwether-s-henchmen": {
  "id": "lor-woolter-jesse-bellwether-s-henchmen",
  "name": "Woolter & Jesse",
  "version": "Bellwether's Henchmen",
  "fullName": "Woolter & Jesse - Bellwether's Henchmen",
  "ink": "Steel",
  "inkable": false,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally"
  ],
  "strength": 4,
  "willpower": 4,
  "lore": 1,
  "keywords": [
   "bodyguard",
   "challenger"
  ],
  "keywordValues": {
   "challenger": 2
  },
  "text": "Bodyguard (This character may enter play exerted. An opposing character who challenges one of your characters must choose one with Bodyguard if able.)\nChallenger +2 (While challenging, this character gets +2 {S}.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_f6b191e458c8495f909626b47e1f2995.avif?1790792935",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_f6b191e458c8495f909626b47e1f2995.avif?1790792935",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_f6b191e458c8495f909626b47e1f2995.avif?1790792935",
   "large": "https://cards.lorcast.io/card/digital/large/crd_f6b191e458c8495f909626b47e1f2995.avif?1790792935"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "178"
 },
 "lor-akood-et-emuti": {
  "id": "lor-akood-et-emuti",
  "name": "Akood et Emuti",
  "fullName": "Akood et Emuti",
  "ink": "Amber",
  "inkable": false,
  "cost": 3,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 3 or more can {E} to sing this song for free.)\nYou pay 2 {I} less for the next character you play this turn. Draw a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_ff15d454e2f84f89a64bf17216e0b5f4.avif?1770259330",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_ff15d454e2f84f89a64bf17216e0b5f4.avif?1770259330",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_ff15d454e2f84f89a64bf17216e0b5f4.avif?1770259330",
   "large": "https://cards.lorcast.io/card/digital/large/crd_ff15d454e2f84f89a64bf17216e0b5f4.avif?1770259330"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "29"
 },
 "lor-angel-siren-singer": {
  "id": "lor-angel-siren-singer",
  "name": "Angel",
  "version": "Siren Singer",
  "fullName": "Angel - Siren Singer",
  "ink": "Amber",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Alien"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [
   "singer"
  ],
  "keywordValues": {
   "singer": 3
  },
  "text": "UNDERDOG If this is your first turn and you're not the first player, you pay 1 {I} less to play this character.\nSinger 3 (This character counts as cost 3 to sing songs.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_ce082b2459af4c0a94a900a468bd9096.avif?1770259311",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_ce082b2459af4c0a94a900a468bd9096.avif?1770259311",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_ce082b2459af4c0a94a900a468bd9096.avif?1770259311",
   "large": "https://cards.lorcast.io/card/digital/large/crd_ce082b2459af4c0a94a900a468bd9096.avif?1770259311"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "25"
 },
 "lor-aurora-delightful-musician": {
  "id": "lor-aurora-delightful-musician",
  "name": "Aurora",
  "version": "Delightful Musician",
  "fullName": "Aurora - Delightful Musician",
  "ink": "Amber",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero",
   "Princess"
  ],
  "strength": 2,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "MELODIC REFRAIN When you play this character, return a song card you played this turn with cost 3 or less from your discard to your hand.\nJOYOUS RECEPTION At the end of your turn, if you played a song this turn, gain 1 lore.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_cf9e33084f684d58a059e96bd7c83c09.avif?1790278515",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_cf9e33084f684d58a059e96bd7c83c09.avif?1790278515",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_cf9e33084f684d58a059e96bd7c83c09.avif?1790278515",
   "large": "https://cards.lorcast.io/card/digital/large/crd_cf9e33084f684d58a059e96bd7c83c09.avif?1790278515"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "19"
 },
 "lor-circle-of-life": {
  "id": "lor-circle-of-life",
  "name": "Circle of Life",
  "fullName": "Circle of Life",
  "ink": "Amber",
  "inkable": true,
  "cost": 8,
  "type": "Song",
  "classifications": [],
  "keywords": [
   "sing_together"
  ],
  "keywordValues": {
   "sing_together": 8
  },
  "text": "Sing Together 8 (Any number of your or your teammates’ characters with total cost 8 or more may {E} to sing this song for free.) Play a character from your discard for free.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_e573fd1307ec42b6b2dbd9ebb94504f0.avif?1755651363",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_e573fd1307ec42b6b2dbd9ebb94504f0.avif?1755651363",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_e573fd1307ec42b6b2dbd9ebb94504f0.avif?1755651363",
   "large": "https://cards.lorcast.io/card/digital/large/crd_e573fd1307ec42b6b2dbd9ebb94504f0.avif?1755651363"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "26"
 },
 "lor-don-karnage-debonair-pirate": {
  "id": "lor-don-karnage-debonair-pirate",
  "name": "Don Karnage",
  "version": "Debonair Pirate",
  "fullName": "Don Karnage - Debonair Pirate",
  "ink": "Emerald",
  "inkable": false,
  "cost": 6,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Villain",
   "Prince",
   "Pirate"
  ],
  "strength": 3,
  "willpower": 6,
  "lore": 2,
  "keywords": [
   "shift"
  ],
  "keywordValues": {
   "shift": 4
  },
  "text": "Shift 4 {I} (You may pay 4 {I} to play this on top of one of your characters named Don Karnage.)\nLASTING IMPRESSION When you play this character, deal 1 damage to each opposing character. This damage can't be reduced by Resist.\nSO SUAVE While this character is exerted, each opposing damaged character gets -1 {L}.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_b79bf29bf61a47aa90a8caab6a510fd9.avif?1790886725",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_b79bf29bf61a47aa90a8caab6a510fd9.avif?1790886725",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_b79bf29bf61a47aa90a8caab6a510fd9.avif?1790886725",
   "large": "https://cards.lorcast.io/card/digital/large/crd_b79bf29bf61a47aa90a8caab6a510fd9.avif?1790886725"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "88"
 },
 "lor-malicious-mean-and-scary": {
  "id": "lor-malicious-mean-and-scary",
  "name": "Malicious, Mean, and Scary",
  "fullName": "Malicious, Mean, and Scary",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 3 or more can {E} to sing this song for free.)\nPut 1 damage counter on each opposing character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_7039c6bce8754b01894d3d1e7868b6b2.avif?1761752397",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_7039c6bce8754b01894d3d1e7868b6b2.avif?1761752397",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_7039c6bce8754b01894d3d1e7868b6b2.avif?1761752397",
   "large": "https://cards.lorcast.io/card/digital/large/crd_7039c6bce8754b01894d3d1e7868b6b2.avif?1761752397"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "97"
 },
 "lor-max-goof-chart-topper": {
  "id": "lor-max-goof-chart-topper",
  "name": "Max Goof",
  "version": "Chart Topper",
  "fullName": "Max Goof - Chart Topper",
  "ink": "Emerald",
  "inkable": true,
  "cost": 6,
  "type": "Character",
  "classifications": [
   "Floodborn",
   "Hero"
  ],
  "strength": 4,
  "willpower": 5,
  "lore": 2,
  "keywords": [
   "shift"
  ],
  "keywordValues": {
   "shift": 4
  },
  "text": "Shift 4 {I} (You may pay 4 {I} to play this on top of one of your characters named Max Goof.)\nNUMBER ONE HIT Whenever this character quests, you may play a song card with cost 4 or less from your discard for free, then put it on the bottom of your deck instead of into your discard.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_520397ac5c7a4811b50c9adea4f2f1c9.avif?1755540594",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_520397ac5c7a4811b50c9adea4f2f1c9.avif?1755540594",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_520397ac5c7a4811b50c9adea4f2f1c9.avif?1755540594",
   "large": "https://cards.lorcast.io/card/digital/large/crd_520397ac5c7a4811b50c9adea4f2f1c9.avif?1755540594"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "77"
 },
 "lor-max-goof-karaoke-star": {
  "id": "lor-max-goof-karaoke-star",
  "name": "Max Goof",
  "version": "Karaoke Star",
  "fullName": "Max Goof - Karaoke Star",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero"
  ],
  "strength": 1,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "SWEET REMIX When you play this character, you may choose and discard a song card. If you do, draw 2 cards.\nBRAND-NEW PLAYLIST While you have 5 or more song cards in your discard, this character gets +3 {L}.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_4dd1978db30c48c59bb51e42294a31ac.avif?1790278574",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_4dd1978db30c48c59bb51e42294a31ac.avif?1790278574",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_4dd1978db30c48c59bb51e42294a31ac.avif?1790278574",
   "large": "https://cards.lorcast.io/card/digital/large/crd_4dd1978db30c48c59bb51e42294a31ac.avif?1790278574"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "89"
 },
 "lor-meilin-lee-losing-control": {
  "id": "lor-meilin-lee-losing-control",
  "name": "Meilin Lee",
  "version": "Losing Control",
  "fullName": "Meilin Lee - Losing Control",
  "ink": "Amber",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero",
   "Red Panda"
  ],
  "strength": 2,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "RED PANDA POWER When you play this character, look at the top 4 cards of your deck. You may reveal a Red Panda character card or a song card and put it into your hand. Put the rest on the bottom of your deck in any order.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_82ecd57e01d94bd18159ea10240ea41f.avif?1783188462",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_82ecd57e01d94bd18159ea10240ea41f.avif?1783188462",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_82ecd57e01d94bd18159ea10240ea41f.avif?1783188462",
   "large": "https://cards.lorcast.io/card/digital/large/crd_82ecd57e01d94bd18159ea10240ea41f.avif?1783188462"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "16"
 },
 "lor-milo-thatch-getting-his-hands-dirty": {
  "id": "lor-milo-thatch-getting-his-hands-dirty",
  "name": "Milo Thatch",
  "version": "Getting His Hands Dirty",
  "fullName": "Milo Thatch - Getting His Hands Dirty",
  "ink": "Emerald",
  "inkable": true,
  "cost": 7,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero"
  ],
  "strength": 5,
  "willpower": 5,
  "lore": 3,
  "keywords": [
   "ward"
  ],
  "text": "Ward\nSCHOLAR'S GAMBIT When you play this character, you may choose and discard a card to return chosen character to their player's hand.\nPRACTICAL KNOWLEDGE At the end of your turn, if 2 or more cards were put into your discard this turn, draw a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_9e585ec03c314f3b9a6299163eb1c9a9.avif?1777687480",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_9e585ec03c314f3b9a6299163eb1c9a9.avif?1777687480",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_9e585ec03c314f3b9a6299163eb1c9a9.avif?1777687480",
   "large": "https://cards.lorcast.io/card/digital/large/crd_9e585ec03c314f3b9a6299163eb1c9a9.avif?1777687480"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "82"
 },
 "lor-prince-phillip-vanquisher-of-foes": {
  "id": "lor-prince-phillip-vanquisher-of-foes",
  "name": "Prince Phillip",
  "version": "Vanquisher of Foes",
  "fullName": "Prince Phillip - Vanquisher of Foes",
  "ink": "Emerald",
  "inkable": true,
  "cost": 9,
  "type": "Character",
  "classifications": [
   "Floodborn",
   "Hero",
   "Prince"
  ],
  "strength": 6,
  "willpower": 6,
  "lore": 3,
  "keywords": [
   "evasive",
   "shift"
  ],
  "keywordValues": {
   "shift": 6
  },
  "text": "Shift 6 {I} (You may pay 6 {I} to play this on top of one of your characters named Prince Phillip.)\nEvasive (Only characters with Evasive can challenge this character.)\nSWIFT AND SURE When you play this character, banish all opposing damaged characters.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_4c762e16709149b79b4f7d895fd1de8b.avif?1755540579",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_4c762e16709149b79b4f7d895fd1de8b.avif?1755540579",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_4c762e16709149b79b4f7d895fd1de8b.avif?1755540579",
   "large": "https://cards.lorcast.io/card/digital/large/crd_4c762e16709149b79b4f7d895fd1de8b.avif?1755540579"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "73"
 },
 "lor-strike-a-good-match": {
  "id": "lor-strike-a-good-match",
  "name": "Strike A Good Match",
  "fullName": "Strike A Good Match",
  "ink": "Emerald",
  "inkable": true,
  "cost": 2,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 2 or more can {E} to sing this song for free.)\nDraw 2 cards, then choose and discard a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_5423fd35369b41ebbfff99eeb1928fc4.avif?1770259622",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_5423fd35369b41ebbfff99eeb1928fc4.avif?1770259622",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_5423fd35369b41ebbfff99eeb1928fc4.avif?1770259622",
   "large": "https://cards.lorcast.io/card/digital/large/crd_5423fd35369b41ebbfff99eeb1928fc4.avif?1770259622"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "94"
 },
 "lor-to-wither-a-flower": {
  "id": "lor-to-wither-a-flower",
  "name": "To Wither a Flower",
  "fullName": "To Wither a Flower",
  "ink": "Emerald",
  "inkable": false,
  "cost": 4,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 4 or more can {E} to sing this song for free.) \nDeal 2 damage to each opposing damaged character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_9bb5ff4d3e2f4134a178dd7381d4a640.avif?1783188895",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_9bb5ff4d3e2f4134a178dd7381d4a640.avif?1783188895",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_9bb5ff4d3e2f4134a178dd7381d4a640.avif?1783188895",
   "large": "https://cards.lorcast.io/card/digital/large/crd_9bb5ff4d3e2f4134a178dd7381d4a640.avif?1783188895"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "101"
 },
 "lor-tod-clever-fox": {
  "id": "lor-tod-clever-fox",
  "name": "Tod",
  "version": "Clever Fox",
  "fullName": "Tod - Clever Fox",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero"
  ],
  "strength": 1,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "PROBLEM SOLVING When you play this character, draw 2 cards, then choose and discard a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_40091465bb8a4c1f8cfeee57f8bd7aba.avif?1783188795",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_40091465bb8a4c1f8cfeee57f8bd7aba.avif?1783188795",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_40091465bb8a4c1f8cfeee57f8bd7aba.avif?1783188795",
   "large": "https://cards.lorcast.io/card/digital/large/crd_40091465bb8a4c1f8cfeee57f8bd7aba.avif?1783188795"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "81"
 },
 "lor-ursula-vanessa": {
  "id": "lor-ursula-vanessa",
  "name": "Ursula",
  "version": "Vanessa",
  "fullName": "Ursula - Vanessa",
  "ink": "Amber",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Villain",
   "Sorcerer"
  ],
  "strength": 1,
  "willpower": 4,
  "lore": 1,
  "keywords": [
   "singer"
  ],
  "keywordValues": {
   "singer": 4
  },
  "text": "Singer 4 (This character counts as cost 4 to sing songs.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_357824b1398340d8979b1ead1c7ff44f.avif?1755650966",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_357824b1398340d8979b1ead1c7ff44f.avif?1755650966",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_357824b1398340d8979b1ead1c7ff44f.avif?1755650966",
   "large": "https://cards.lorcast.io/card/digital/large/crd_357824b1398340d8979b1ead1c7ff44f.avif?1755650966"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "22"
 },
 "lor-besties-assemble": {
  "id": "lor-besties-assemble",
  "name": "Besties, Assemble!",
  "fullName": "Besties, Assemble!",
  "ink": "Amber",
  "inkable": true,
  "cost": 1,
  "type": "Action",
  "classifications": [],
  "keywords": [],
  "text": "Look at the top 4 cards of your deck. You may reveal a character card and put it into your hand. Put the rest on the bottom of your deck in any order.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_d4497d30198144bd817e8dc4a8250c19.avif?1783188554",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_d4497d30198144bd817e8dc4a8250c19.avif?1783188554",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_d4497d30198144bd817e8dc4a8250c19.avif?1783188554",
   "large": "https://cards.lorcast.io/card/digital/large/crd_d4497d30198144bd817e8dc4a8250c19.avif?1783188554"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "34"
 },
 "lor-daisy-duck-ghost-finder": {
  "id": "lor-daisy-duck-ghost-finder",
  "name": "Daisy Duck",
  "version": "Ghost Finder",
  "fullName": "Daisy Duck - Ghost Finder",
  "ink": "Sapphire",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero",
   "Detective"
  ],
  "strength": 2,
  "willpower": 3,
  "lore": 1,
  "keywords": [
   "support"
  ],
  "text": "Support (Whenever this character quests, you may add their {S} to another chosen character's {S} this turn.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_9193681ad61242069ba2fe957ca8cb8d.avif?1761764368",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_9193681ad61242069ba2fe957ca8cb8d.avif?1761764368",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_9193681ad61242069ba2fe957ca8cb8d.avif?1761764368",
   "large": "https://cards.lorcast.io/card/digital/large/crd_9193681ad61242069ba2fe957ca8cb8d.avif?1761764368"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "141"
 },
 "lor-darkwing-duck-drake-mallard": {
  "id": "lor-darkwing-duck-drake-mallard",
  "name": "Darkwing Duck",
  "version": "Drake Mallard",
  "fullName": "Darkwing Duck - Drake Mallard",
  "ink": "Sapphire",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Super",
   "Hero",
   "Detective"
  ],
  "strength": 4,
  "willpower": 1,
  "lore": 1,
  "keywords": [
   "ward"
  ],
  "text": "Ward (Opponents can't choose this character except to challenge.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_39abc3bfefc14489beca55a40a48153c.avif?1770259853",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_39abc3bfefc14489beca55a40a48153c.avif?1770259853",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_39abc3bfefc14489beca55a40a48153c.avif?1770259853",
   "large": "https://cards.lorcast.io/card/digital/large/crd_39abc3bfefc14489beca55a40a48153c.avif?1770259853"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "145"
 },
 "lor-eilonwy-princess-of-llyr": {
  "id": "lor-eilonwy-princess-of-llyr",
  "name": "Eilonwy",
  "version": "Princess of Llyr",
  "fullName": "Eilonwy - Princess of Llyr",
  "ink": "Amber",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Princess"
  ],
  "strength": 2,
  "willpower": 1,
  "lore": 1,
  "keywords": [
   "support"
  ],
  "text": "Support (Whenever this character quests, you may add their {S} to another chosen character's {S} this turn.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_495426e5c16b4039977439b3c7a9b9e2.avif?1761751958",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_495426e5c16b4039977439b3c7a9b9e2.avif?1761751958",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_495426e5c16b4039977439b3c7a9b9e2.avif?1761751958",
   "large": "https://cards.lorcast.io/card/digital/large/crd_495426e5c16b4039977439b3c7a9b9e2.avif?1761751958"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "7"
 },
 "lor-elisa-maza-hardworking-detective": {
  "id": "lor-elisa-maza-hardworking-detective",
  "name": "Elisa Maza",
  "version": "Hardworking Detective",
  "fullName": "Elisa Maza - Hardworking Detective",
  "ink": "Amber",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero",
   "Detective"
  ],
  "strength": 3,
  "willpower": 4,
  "lore": 1,
  "keywords": [],
  "text": "FOLLOW THE TRAIL When you play this character, if you have another Detective character in play, chosen opponent reveals their hand and discards a non-character card of your choice.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_816b5cef943b4639a101f20c79b654f4.avif?1790442538",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_816b5cef943b4639a101f20c79b654f4.avif?1790442538",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_816b5cef943b4639a101f20c79b654f4.avif?1790442538",
   "large": "https://cards.lorcast.io/card/digital/large/crd_816b5cef943b4639a101f20c79b654f4.avif?1790442538"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "16"
 },
 "lor-fangmeyer-icy-officer": {
  "id": "lor-fangmeyer-icy-officer",
  "name": "Fangmeyer",
  "version": "Icy Officer",
  "fullName": "Fangmeyer - Icy Officer",
  "ink": "Amber",
  "inkable": false,
  "cost": 5,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Detective"
  ],
  "strength": 4,
  "willpower": 4,
  "lore": 2,
  "keywords": [],
  "text": "REQUEST REINFORCEMENTS When you play this character, you may return a Detective character card from your discard to your hand.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_f3392db6475445bbb5ad6f608dc86c4b.avif?1770259243",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_f3392db6475445bbb5ad6f608dc86c4b.avif?1770259243",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_f3392db6475445bbb5ad6f608dc86c4b.avif?1770259243",
   "large": "https://cards.lorcast.io/card/digital/large/crd_f3392db6475445bbb5ad6f608dc86c4b.avif?1770259243"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "10"
 },
 "lor-gaston-superior-archer": {
  "id": "lor-gaston-superior-archer",
  "name": "Gaston",
  "version": "Superior Archer",
  "fullName": "Gaston - Superior Archer",
  "ink": "Amber",
  "inkable": true,
  "cost": 5,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Villain"
  ],
  "strength": 3,
  "willpower": 4,
  "lore": 1,
  "keywords": [],
  "text": "WATCH THIS! When you play this character, you may banish chosen character with 5 {S} or more.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_ea561561e96748fdab5fcca6c4f6766a.avif?1783188460",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_ea561561e96748fdab5fcca6c4f6766a.avif?1783188460",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_ea561561e96748fdab5fcca6c4f6766a.avif?1783188460",
   "large": "https://cards.lorcast.io/card/digital/large/crd_ea561561e96748fdab5fcca6c4f6766a.avif?1783188460"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "15"
 },
 "lor-grandmother-willow-ancient-advisor": {
  "id": "lor-grandmother-willow-ancient-advisor",
  "name": "Grandmother Willow",
  "version": "Ancient Advisor",
  "fullName": "Grandmother Willow - Ancient Advisor",
  "ink": "Amber",
  "inkable": false,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Mentor"
  ],
  "strength": 1,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "SMOOTH THE WAY Once during your turn, you pay 1 {I} less for the next character you play this turn.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_a3822d68287f451baa20438d5a31e307.avif?1770259256",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_a3822d68287f451baa20438d5a31e307.avif?1770259256",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_a3822d68287f451baa20438d5a31e307.avif?1770259256",
   "large": "https://cards.lorcast.io/card/digital/large/crd_a3822d68287f451baa20438d5a31e307.avif?1770259256"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "13"
 },
 "lor-higgins-undercover-officer": {
  "id": "lor-higgins-undercover-officer",
  "name": "Higgins",
  "version": "Undercover Officer",
  "fullName": "Higgins - Undercover Officer",
  "ink": "Amber",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Ally",
   "Detective"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_0511a324cc744453bb56c0d34d8f8d2a.avif?1761751951",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_0511a324cc744453bb56c0d34d8f8d2a.avif?1761751951",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_0511a324cc744453bb56c0d34d8f8d2a.avif?1761751951",
   "large": "https://cards.lorcast.io/card/digital/large/crd_0511a324cc744453bb56c0d34d8f8d2a.avif?1761751951"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "5"
 },
 "lor-judy-hopps-always-vigilant": {
  "id": "lor-judy-hopps-always-vigilant",
  "name": "Judy Hopps",
  "version": "Always Vigilant",
  "fullName": "Judy Hopps - Always Vigilant",
  "ink": "Amber",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero",
   "Detective"
  ],
  "strength": 4,
  "willpower": 4,
  "lore": 1,
  "keywords": [
   "shift"
  ],
  "keywordValues": {
   "shift": 2
  },
  "text": "Shift 2 {I} (You may pay 2 {I} to play this on top of one of your characters named Judy Hopps.)\nGOT YOU NOW When you play this character, if you played another character this turn, you may banish chosen character with 5 {S} or more.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_c0ecc42e2ece4bf393944a85ac0a8763.avif?1790792829",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_c0ecc42e2ece4bf393944a85ac0a8763.avif?1790792829",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_c0ecc42e2ece4bf393944a85ac0a8763.avif?1790792829",
   "large": "https://cards.lorcast.io/card/digital/large/crd_c0ecc42e2ece4bf393944a85ac0a8763.avif?1790792829"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "24"
 },
 "lor-judy-hopps-day-camp-instructor": {
  "id": "lor-judy-hopps-day-camp-instructor",
  "name": "Judy Hopps",
  "version": "Day Camp Instructor",
  "fullName": "Judy Hopps - Day Camp Instructor",
  "ink": "Sapphire",
  "inkable": false,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero",
   "Detective"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [
   "support"
  ],
  "text": "Support (Whenever this character quests, you may add their {S} to another chosen character's {S} this turn.)\nLEND A PAW When you play this character, if you played another character this turn, you may put the top card of your deck into your inkwell facedown and exerted.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_c88e409716e8466b8850451676e23c0c.avif?1790278637",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_c88e409716e8466b8850451676e23c0c.avif?1790278637",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_c88e409716e8466b8850451676e23c0c.avif?1790278637",
   "large": "https://cards.lorcast.io/card/digital/large/crd_c88e409716e8466b8850451676e23c0c.avif?1790278637"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "154"
 },
 "lor-judy-hopps-helpful-officer": {
  "id": "lor-judy-hopps-helpful-officer",
  "name": "Judy Hopps",
  "version": "Helpful Officer",
  "fullName": "Judy Hopps - Helpful Officer",
  "ink": "Amber",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero",
   "Detective"
  ],
  "strength": 2,
  "willpower": 1,
  "lore": 1,
  "keywords": [],
  "text": "TO THE RESCUE When you play this character, remove up to 2 damage from chosen character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_a20ade77fd92426eacb8dbf72861a997.avif?1790792826",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_a20ade77fd92426eacb8dbf72861a997.avif?1790792826",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_a20ade77fd92426eacb8dbf72861a997.avif?1790792826",
   "large": "https://cards.lorcast.io/card/digital/large/crd_a20ade77fd92426eacb8dbf72861a997.avif?1790792826"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "9"
 },
 "lor-judy-hopps-lead-detective": {
  "id": "lor-judy-hopps-lead-detective",
  "name": "Judy Hopps",
  "version": "Lead Detective",
  "fullName": "Judy Hopps - Lead Detective",
  "ink": "Sapphire",
  "inkable": true,
  "cost": 6,
  "type": "Character",
  "classifications": [
   "Floodborn",
   "Hero",
   "Detective"
  ],
  "strength": 6,
  "willpower": 4,
  "lore": 2,
  "keywords": [
   "shift"
  ],
  "keywordValues": {
   "shift": 4
  },
  "text": "Shift 4 {I} (You may pay 4 {I} to play this on top of one of your characters named Judy Hopps.)\nLATERAL THINKING During your turn, your Detective characters gain Alert and Resist +2. (They can challenge as if they had Evasive. Damage dealt to them is reduced by 2.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_8b5e1f11dda44f6890e67ab6f2d065b5.avif?1761764484",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_8b5e1f11dda44f6890e67ab6f2d065b5.avif?1761764484",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_8b5e1f11dda44f6890e67ab6f2d065b5.avif?1761764484",
   "large": "https://cards.lorcast.io/card/digital/large/crd_8b5e1f11dda44f6890e67ab6f2d065b5.avif?1761764484"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "150"
 },
 "lor-judy-hopps-on-the-case": {
  "id": "lor-judy-hopps-on-the-case",
  "name": "Judy Hopps",
  "version": "On the Case",
  "fullName": "Judy Hopps - On the Case",
  "ink": "Sapphire",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero",
   "Detective"
  ],
  "strength": 4,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "HIDDEN CLUES When you play this character, if you have another Detective character in play, you may put chosen item into its player's inkwell facedown and exerted.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_23a4b454b25c4c2f98c8e42664bc2394.avif?1761764351",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_23a4b454b25c4c2f98c8e42664bc2394.avif?1761764351",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_23a4b454b25c4c2f98c8e42664bc2394.avif?1761764351",
   "large": "https://cards.lorcast.io/card/digital/large/crd_23a4b454b25c4c2f98c8e42664bc2394.avif?1761764351"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "137"
 },
 "lor-judy-hopps-uncovering-clues": {
  "id": "lor-judy-hopps-uncovering-clues",
  "name": "Judy Hopps",
  "version": "Uncovering Clues",
  "fullName": "Judy Hopps - Uncovering Clues",
  "ink": "Sapphire",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero",
   "Detective"
  ],
  "strength": 3,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "THOROUGH INVESTIGATION When you play this character and whenever she quests, look at the top 3 cards of your deck. You may reveal a Detective character card and put it into your hand. Put the rest on the bottom of your deck in any order.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_977a785a450a4621b0dcff4404592877.avif?1761764552",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_977a785a450a4621b0dcff4404592877.avif?1761764552",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_977a785a450a4621b0dcff4404592877.avif?1761764552",
   "large": "https://cards.lorcast.io/card/digital/large/crd_977a785a450a4621b0dcff4404592877.avif?1761764552"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "156"
 },
 "lor-mickey-mouse-expedition-leader": {
  "id": "lor-mickey-mouse-expedition-leader",
  "name": "Mickey Mouse",
  "version": "Expedition Leader",
  "fullName": "Mickey Mouse - Expedition Leader",
  "ink": "Amber",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero"
  ],
  "strength": 2,
  "willpower": 3,
  "lore": 2,
  "keywords": [],
  "text": "LONG JOURNEY This character may enter play exerted.\nSECRET PATH While this character is exerted, whenever one of your other characters quests, chosen opposing character gets -2 {S} until the start of your next turn.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_c1295a70475b44d392fa06adbbc74b6b.avif?1777687234",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_c1295a70475b44d392fa06adbbc74b6b.avif?1777687234",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_c1295a70475b44d392fa06adbbc74b6b.avif?1777687234",
   "large": "https://cards.lorcast.io/card/digital/large/crd_c1295a70475b44d392fa06adbbc74b6b.avif?1777687234"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "26"
 },
 "lor-mowgli-man-cub": {
  "id": "lor-mowgli-man-cub",
  "name": "Mowgli",
  "version": "Man Cub",
  "fullName": "Mowgli - Man Cub",
  "ink": "Amber",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero"
  ],
  "strength": 1,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "HAVE A BETTER LOOK When you play this character, chosen opponent reveals their hand and discards a non-character card of their choice.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_8cb497be95844e9ba41be7ed0e6aa2e2.avif?1761752015",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_8cb497be95844e9ba41be7ed0e6aa2e2.avif?1761752015",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_8cb497be95844e9ba41be7ed0e6aa2e2.avif?1761752015",
   "large": "https://cards.lorcast.io/card/digital/large/crd_8cb497be95844e9ba41be7ed0e6aa2e2.avif?1761752015"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "19"
 },
 "lor-nick-wilde-providing-backup": {
  "id": "lor-nick-wilde-providing-backup",
  "name": "Nick Wilde",
  "version": "Providing Backup",
  "fullName": "Nick Wilde - Providing Backup",
  "ink": "Amber",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Detective"
  ],
  "strength": 3,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "I'VE GOT THIS While you have another Detective character in play, this character gains Support. (Whenever they quest, you may add their {S} to another chosen character's {S} this turn.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_0777949fd088446fb7fea975ea0657cd.avif?1790278524",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_0777949fd088446fb7fea975ea0657cd.avif?1790278524",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_0777949fd088446fb7fea975ea0657cd.avif?1790278524",
   "large": "https://cards.lorcast.io/card/digital/large/crd_0777949fd088446fb7fea975ea0657cd.avif?1790278524"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "25"
 },
 "lor-nick-wilde-toy-drive-officer": {
  "id": "lor-nick-wilde-toy-drive-officer",
  "name": "Nick Wilde",
  "version": "Toy Drive Officer",
  "fullName": "Nick Wilde - Toy Drive Officer",
  "ink": "Amber",
  "inkable": false,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Ally",
   "Detective"
  ],
  "strength": 2,
  "willpower": 4,
  "lore": 1,
  "keywords": [
   "support"
  ],
  "text": "Support (Whenever this character quests, you may add their {S} to another chosen character's {S} this turn.)\nCOMMUNITY OUTREACH At the end of your turn, if you played 2 or more characters this turn, draw a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_0050687e0cc045c3b51985a3a54cb945.avif?1790869213",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_0050687e0cc045c3b51985a3a54cb945.avif?1790869213",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_0050687e0cc045c3b51985a3a54cb945.avif?1790869213",
   "large": "https://cards.lorcast.io/card/digital/large/crd_0050687e0cc045c3b51985a3a54cb945.avif?1790869213"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "14"
 },
 "lor-cheshire-cat-inexplicable": {
  "id": "lor-cheshire-cat-inexplicable",
  "name": "Cheshire Cat",
  "version": "Inexplicable",
  "fullName": "Cheshire Cat - Inexplicable",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Whisper"
  ],
  "strength": 3,
  "willpower": 4,
  "lore": 1,
  "keywords": [],
  "text": "Boost 2 {I} (Once during your turn, you may pay 2 {I} to put the top card of your deck facedown under this character.)\nIT'S LOADS OF FUN Whenever you put a card under this character, you may move up to 2 damage counters from chosen character to chosen opposing character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_19c39ba1fb674390bbb747f8cdcaa9c3.avif?1761752209",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_19c39ba1fb674390bbb747f8cdcaa9c3.avif?1761752209",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_19c39ba1fb674390bbb747f8cdcaa9c3.avif?1761752209",
   "large": "https://cards.lorcast.io/card/digital/large/crd_19c39ba1fb674390bbb747f8cdcaa9c3.avif?1761752209"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "60"
 },
 "lor-dale-ready-for-his-shot": {
  "id": "lor-dale-ready-for-his-shot",
  "name": "Dale",
  "version": "Ready for His Shot",
  "fullName": "Dale - Ready for His Shot",
  "ink": "Amber",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero"
  ],
  "strength": 0,
  "willpower": 4,
  "lore": 2,
  "keywords": [],
  "text": "SPIKE SUIT During challenges, your characters deal damage with their {W} instead of their {S}.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_66a5c1d3ac3e4e2c894c5a8604c10cc2.avif?1777687217",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_66a5c1d3ac3e4e2c894c5a8604c10cc2.avif?1777687217",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_66a5c1d3ac3e4e2c894c5a8604c10cc2.avif?1777687217",
   "large": "https://cards.lorcast.io/card/digital/large/crd_66a5c1d3ac3e4e2c894c5a8604c10cc2.avif?1777687217"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "22"
 },
 "lor-demona-imperious-spellcaster": {
  "id": "lor-demona-imperious-spellcaster",
  "name": "Demona",
  "version": "Imperious Spellcaster",
  "fullName": "Demona - Imperious Spellcaster",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Villain",
   "Gargoyle",
   "Sorcerer"
  ],
  "strength": 4,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "IMPETUS IMPROVISUS Choose and discard a card - Chosen Gargoyle character gains Rush and Evasive until the start of your next turn. (They can challenge the turn they're played. Only characters with Evasive can challenge them.)\r\nSTONE BY DAY If you have 3 or more cards in your hand, this character can't ready.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_6f1045b525e1410d8b86572ee368510b.avif?1790871982",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_6f1045b525e1410d8b86572ee368510b.avif?1790871982",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_6f1045b525e1410d8b86572ee368510b.avif?1790871982",
   "large": "https://cards.lorcast.io/card/digital/large/crd_6f1045b525e1410d8b86572ee368510b.avif?1790871982"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "56"
 },
 "lor-demona-scourge-of-the-wyvern-clan": {
  "id": "lor-demona-scourge-of-the-wyvern-clan",
  "name": "Demona",
  "version": "Scourge of the Wyvern Clan",
  "fullName": "Demona - Scourge of the Wyvern Clan",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 6,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Villain",
   "Gargoyle",
   "Sorcerer"
  ],
  "strength": 5,
  "willpower": 6,
  "lore": 2,
  "keywords": [],
  "text": "AD SAXUM COMMUTATE When you play this character, exert all opposing characters. Then, each player with fewer than 3 cards in their hand draws until they have 3.\nSTONE BY DAY If you have 3 or more cards in your hand, this character can't ready.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_a6116dcba33643b9a31897960a2267f1.avif?1761752185",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_a6116dcba33643b9a31897960a2267f1.avif?1761752185",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_a6116dcba33643b9a31897960a2267f1.avif?1761752185",
   "large": "https://cards.lorcast.io/card/digital/large/crd_a6116dcba33643b9a31897960a2267f1.avif?1761752185"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "55"
 },
 "lor-goliath-transformed-warrior": {
  "id": "lor-goliath-transformed-warrior",
  "name": "Goliath",
  "version": "Transformed Warrior",
  "fullName": "Goliath - Transformed Warrior",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero",
   "Gargoyle"
  ],
  "strength": 5,
  "willpower": 5,
  "lore": 1,
  "keywords": [],
  "text": "WHEN NIGHT FALLS Once during your turn, you may choose and discard a card. If you do, move up to 2 damage from this character to chosen opposing character.\nSTONE BY DAY If you have 3 or more cards in your hand, this character can't ready.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_88d01d81e9344671b6534f6f964a68d6.avif?1790792849",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_88d01d81e9344671b6534f6f964a68d6.avif?1790792849",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_88d01d81e9344671b6534f6f964a68d6.avif?1790792849",
   "large": "https://cards.lorcast.io/card/digital/large/crd_88d01d81e9344671b6534f6f964a68d6.avif?1790792849"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "53"
 },
 "lor-hades-looking-for-a-deal": {
  "id": "lor-hades-looking-for-a-deal",
  "name": "Hades",
  "version": "Looking for a Deal",
  "fullName": "Hades - Looking for a Deal",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 5,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Villain",
   "Deity"
  ],
  "strength": 3,
  "willpower": 4,
  "lore": 1,
  "keywords": [],
  "text": "WHAT D'YA SAY? When you play this character, you may choose an opposing character. If you do, draw 2 cards unless that character’s player puts that card on the bottom of their deck.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_d4514592d27b40cca5821f510aea2db2.avif?1761752189",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_d4514592d27b40cca5821f510aea2db2.avif?1761752189",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_d4514592d27b40cca5821f510aea2db2.avif?1761752189",
   "large": "https://cards.lorcast.io/card/digital/large/crd_d4514592d27b40cca5821f510aea2db2.avif?1761752189"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "56"
 },
 "lor-hamm-piggy-bank": {
  "id": "lor-hamm-piggy-bank",
  "name": "Hamm",
  "version": "Piggy Bank",
  "fullName": "Hamm - Piggy Bank",
  "ink": "Amber",
  "inkable": true,
  "cost": 2,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Toy"
  ],
  "strength": 2,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "LOOSE CHANGE {E} — You pay 1 {I} less for the next character you play this turn.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_44d3ef4753ac4e039c91e30ecfe1dcaf.avif?1777687153",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_44d3ef4753ac4e039c91e30ecfe1dcaf.avif?1777687153",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_44d3ef4753ac4e039c91e30ecfe1dcaf.avif?1777687153",
   "large": "https://cards.lorcast.io/card/digital/large/crd_44d3ef4753ac4e039c91e30ecfe1dcaf.avif?1777687153"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "11"
 },
 "lor-isis-vanderchill-ice-queen-of-st-canard": {
  "id": "lor-isis-vanderchill-ice-queen-of-st-canard",
  "name": "Isis Vanderchill",
  "version": "Ice Queen of St. Canard",
  "fullName": "Isis Vanderchill - Ice Queen of St. Canard",
  "ink": "Amethyst",
  "inkable": false,
  "cost": 4,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Super",
   "Villain"
  ],
  "strength": 4,
  "willpower": 4,
  "lore": 1,
  "keywords": [],
  "text": "CHILL OUT When you play this character, exert chosen opposing character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_48084ac3a18c452cadbabd4675f9672b.avif?1770259371",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_48084ac3a18c452cadbabd4675f9672b.avif?1770259371",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_48084ac3a18c452cadbabd4675f9672b.avif?1770259371",
   "large": "https://cards.lorcast.io/card/digital/large/crd_48084ac3a18c452cadbabd4675f9672b.avif?1770259371"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "38"
 },
 "lor-lionheart-incumbent-mayor": {
  "id": "lor-lionheart-incumbent-mayor",
  "name": "Lionheart",
  "version": "Incumbent Mayor",
  "fullName": "Lionheart - Incumbent Mayor",
  "ink": "Amber",
  "inkable": true,
  "cost": 6,
  "type": "Character",
  "classifications": [
   "Storyborn"
  ],
  "strength": 4,
  "willpower": 7,
  "lore": 2,
  "keywords": [
   "bodyguard"
  ],
  "text": "Bodyguard (This character may enter play exerted. An opposing character who challenges one of your characters must choose one with Bodyguard if able.)\nAPPROVAL RATING When you play this character, up to 2 chosen characters get +1 {L} this turn.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_7cedada74484495e959d935b6a17b138.avif?1790278511",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_7cedada74484495e959d935b6a17b138.avif?1790278511",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_7cedada74484495e959d935b6a17b138.avif?1790278511",
   "large": "https://cards.lorcast.io/card/digital/large/crd_7cedada74484495e959d935b6a17b138.avif?1790278511"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "18"
 },
 "lor-luisa-madrigal-pushing-through": {
  "id": "lor-luisa-madrigal-pushing-through",
  "name": "Luisa Madrigal",
  "version": "Pushing Through",
  "fullName": "Luisa Madrigal - Pushing Through",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Madrigal"
  ],
  "strength": 0,
  "willpower": 3,
  "lore": 1,
  "keywords": [
   "challenger"
  ],
  "keywordValues": {
   "challenger": 2
  },
  "text": "Challenger +2 (While challenging, this character gets +2 {S}.)",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_e3a969791b0146e9af4d258746a3289f.avif?1777687403",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_e3a969791b0146e9af4d258746a3289f.avif?1777687403",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_e3a969791b0146e9af4d258746a3289f.avif?1777687403",
   "large": "https://cards.lorcast.io/card/digital/large/crd_e3a969791b0146e9af4d258746a3289f.avif?1777687403"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "62"
 },
 "lor-merlin-s-shop-and-smithy-magical-market": {
  "id": "lor-merlin-s-shop-and-smithy-magical-market",
  "name": "Merlin's Shop and Smithy",
  "version": "Magical Market",
  "fullName": "Merlin's Shop and Smithy - Magical Market",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 2,
  "type": "Location",
  "classifications": [
   "Hyperia City"
  ],
  "willpower": 6,
  "lore": 0,
  "moveCost": 2,
  "keywords": [],
  "text": "OPEN FOR BUSINESS Once during your turn, whenever a character moves here, draw a card and gain 1 lore.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_ac48e83f0cec4636ae8d4db35632ba27.avif?1790872739",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_ac48e83f0cec4636ae8d4db35632ba27.avif?1790872739",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_ac48e83f0cec4636ae8d4db35632ba27.avif?1790872739",
   "large": "https://cards.lorcast.io/card/digital/large/crd_ac48e83f0cec4636ae8d4db35632ba27.avif?1790872739"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "68"
 },
 "lor-rafiki-mystical-fighter": {
  "id": "lor-rafiki-mystical-fighter",
  "name": "Rafiki",
  "version": "Mystical Fighter",
  "fullName": "Rafiki - Mystical Fighter",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Mentor",
   "Sorcerer"
  ],
  "strength": 0,
  "willpower": 2,
  "lore": 1,
  "keywords": [
   "challenger"
  ],
  "keywordValues": {
   "challenger": 3
  },
  "text": "Challenger +3 (While challenging, this character gets +3 {S}.)\nANCIENT SKILLS Whenever he challenges a Hyena character, this character takes no damage from the challenge.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_f0b125bab638401e834b91dc4577a894.avif?1755540310",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_f0b125bab638401e834b91dc4577a894.avif?1755540310",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_f0b125bab638401e834b91dc4577a894.avif?1755540310",
   "large": "https://cards.lorcast.io/card/digital/large/crd_f0b125bab638401e834b91dc4577a894.avif?1755540310"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "9",
  "collectorNumber": "36"
 },
 "lor-the-horseman-strikes": {
  "id": "lor-the-horseman-strikes",
  "name": "The Horseman Strikes!",
  "fullName": "The Horseman Strikes!",
  "ink": "Amber",
  "inkable": true,
  "cost": 3,
  "type": "Action",
  "classifications": [],
  "keywords": [],
  "text": "Draw a card. You may banish chosen character with Evasive.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_47696b283a634a63be19e785284804a6.avif?1761752063",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_47696b283a634a63be19e785284804a6.avif?1761752063",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_47696b283a634a63be19e785284804a6.avif?1761752063",
   "large": "https://cards.lorcast.io/card/digital/large/crd_47696b283a634a63be19e785284804a6.avif?1761752063"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "29"
 },
 "lor-don-karnage-khan-s-courier": {
  "id": "lor-don-karnage-khan-s-courier",
  "name": "Don Karnage",
  "version": "Khan's Courier",
  "fullName": "Don Karnage - Khan's Courier",
  "ink": "Emerald",
  "inkable": true,
  "cost": 1,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Villain",
   "Prince",
   "Pirate"
  ],
  "strength": 2,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_e0b684be664d4be6ad54627dfdbc32e3.avif?1790872969",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_e0b684be664d4be6ad54627dfdbc32e3.avif?1790872969",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_e0b684be664d4be6ad54627dfdbc32e3.avif?1790872969",
   "large": "https://cards.lorcast.io/card/digital/large/crd_e0b684be664d4be6ad54627dfdbc32e3.avif?1790872969"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "70"
 },
 "lor-elsa-exploring-the-unknown": {
  "id": "lor-elsa-exploring-the-unknown",
  "name": "Elsa",
  "version": "Exploring the Unknown",
  "fullName": "Elsa - Exploring the Unknown",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Dreamborn",
   "Hero",
   "Queen",
   "Sorcerer"
  ],
  "strength": 1,
  "willpower": 3,
  "lore": 1,
  "keywords": [],
  "text": "CLOSER LOOK When you play this character, you may draw a card.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_df577add2294407d8594959234177041.avif?1761752140",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_df577add2294407d8594959234177041.avif?1761752140",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_df577add2294407d8594959234177041.avif?1761752140",
   "large": "https://cards.lorcast.io/card/digital/large/crd_df577add2294407d8594959234177041.avif?1761752140"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "45"
 },
 "lor-lenny-toy-binoculars": {
  "id": "lor-lenny-toy-binoculars",
  "name": "Lenny",
  "version": "Toy Binoculars",
  "fullName": "Lenny - Toy Binoculars",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Ally",
   "Toy"
  ],
  "strength": 0,
  "willpower": 2,
  "lore": 1,
  "keywords": [],
  "text": "TAKE A GOOD LOOK When you play this character, chosen opponent reveals their hand and discards an action card of your choice.\nCOMIN' UP FAST Once during your turn, whenever you play an action, you may ready this character.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_58a1ca8c3c3c4dfa9deebc214c49e4b1.avif?1777687469",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_58a1ca8c3c3c4dfa9deebc214c49e4b1.avif?1777687469",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_58a1ca8c3c3c4dfa9deebc214c49e4b1.avif?1777687469",
   "large": "https://cards.lorcast.io/card/digital/large/crd_58a1ca8c3c3c4dfa9deebc214c49e4b1.avif?1777687469"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "12",
  "collectorNumber": "79"
 },
 "lor-aladdin-genie-mischievous-pals": {
  "id": "lor-aladdin-genie-mischievous-pals",
  "name": "Aladdin & Genie",
  "version": "Mischievous Pals",
  "fullName": "Aladdin & Genie - Mischievous Pals",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 5,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Team",
   "Hero"
  ],
  "strength": 3,
  "willpower": 3,
  "lore": 2,
  "keywords": [
   "shift"
  ],
  "keywordValues": {
   "shift": 3
  },
  "text": "Shift 3 {I} (You may pay 3 {I} to play this on top of one of your characters named Aladdin or Genie.)\nSLEIGHT OF HAND When you play this character, you may put any number of cards from your hand on the bottom of your deck in any order. If you do, draw that number of cards plus 1.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_b0820bdd94db41b597a5bafeb75e9e96.avif?1783188683",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_b0820bdd94db41b597a5bafeb75e9e96.avif?1783188683",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_b0820bdd94db41b597a5bafeb75e9e96.avif?1783188683",
   "large": "https://cards.lorcast.io/card/digital/large/crd_b0820bdd94db41b597a5bafeb75e9e96.avif?1783188683"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "13",
  "collectorNumber": "59",
  "shiftBaseNames": [
   "Aladdin",
   "Genie"
  ]
 },
 "lor-taran-magically-armed": {
  "id": "lor-taran-magically-armed",
  "name": "Taran",
  "version": "Magically Armed",
  "fullName": "Taran - Magically Armed",
  "ink": "Amethyst",
  "inkable": false,
  "cost": 5,
  "type": "Character",
  "classifications": [
   "Storyborn",
   "Hero"
  ],
  "strength": 5,
  "willpower": 5,
  "lore": 1,
  "keywords": [
   "rush"
  ],
  "text": "Rush (This character can challenge the turn they're played.) WEAKEN THE CAULDRON When you play this character, put up to 2 cards from chosen player's discard on the bottom of their deck in any order.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_b0231e5ba8c34691ac5bf29e6fc96c46.avif?1770259399",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_b0231e5ba8c34691ac5bf29e6fc96c46.avif?1770259399",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_b0231e5ba8c34691ac5bf29e6fc96c46.avif?1770259399",
   "large": "https://cards.lorcast.io/card/digital/large/crd_b0231e5ba8c34691ac5bf29e6fc96c46.avif?1770259399"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "44"
 },
 "lor-junior-woodchuck-guidebook": {
  "id": "lor-junior-woodchuck-guidebook",
  "name": "Junior Woodchuck Guidebook",
  "fullName": "Junior Woodchuck Guidebook",
  "ink": "Amethyst",
  "inkable": true,
  "cost": 2,
  "type": "Item",
  "classifications": [],
  "keywords": [],
  "text": "THE BOOK KNOWS EVERYTHING {E}, 1 {I}, Banish this item — Draw 2 cards.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_531cdf5a74f047b29e6129e583b12aa3.avif?1761752270",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_531cdf5a74f047b29e6129e583b12aa3.avif?1761752270",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_531cdf5a74f047b29e6129e583b12aa3.avif?1761752270",
   "large": "https://cards.lorcast.io/card/digital/large/crd_531cdf5a74f047b29e6129e583b12aa3.avif?1761752270"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "10",
  "collectorNumber": "66"
 },
 "lor-retro-evolution-device": {
  "id": "lor-retro-evolution-device",
  "name": "Retro Evolution Device",
  "fullName": "Retro Evolution Device",
  "ink": "Emerald",
  "inkable": true,
  "cost": 3,
  "type": "Item",
  "classifications": [],
  "keywords": [],
  "text": "TURN INTO DINOSAUR {E}, 1 {I}, Banish chosen character of yours — Play a character with cost up to 2 more than the banished character for free.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_a7afac820f8249d9896e3cc693fe0094.avif?1770259649",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_a7afac820f8249d9896e3cc693fe0094.avif?1770259649",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_a7afac820f8249d9896e3cc693fe0094.avif?1770259649",
   "large": "https://cards.lorcast.io/card/digital/large/crd_a7afac820f8249d9896e3cc693fe0094.avif?1770259649"
  },
  "legalities": {
   "core": "legal",
   "infinity": "legal"
  },
  "setCode": "11",
  "collectorNumber": "100"
 },
 "lor-everyone-knows-juanita": {
  "id": "lor-everyone-knows-juanita",
  "name": "Everyone Knows Juanita",
  "fullName": "Everyone Knows Juanita",
  "ink": "Amethyst",
  "inkable": false,
  "cost": 5,
  "type": "Song",
  "classifications": [],
  "keywords": [],
  "text": "(A character with cost 5 or more can {E} to sing this song for free.)\nDraw 2 cards. If you have 10 or more cards in your discard, draw 3 cards instead.",
  "imageUrl": "https://cards.lorcast.io/card/digital/normal/crd_7799029b28da4f72b7755e36a9f8c3a6.avif?1790278554",
  "imageUris": {
   "small": "https://cards.lorcast.io/card/digital/small/crd_7799029b28da4f72b7755e36a9f8c3a6.avif?1790278554",
   "normal": "https://cards.lorcast.io/card/digital/normal/crd_7799029b28da4f72b7755e36a9f8c3a6.avif?1790278554",
   "large": "https://cards.lorcast.io/card/digital/large/crd_7799029b28da4f72b7755e36a9f8c3a6.avif?1790278554"
  },
  "legalities": {
   "core": "legal"
  },
  "setCode": "14",
  "collectorNumber": "60"
 }
};

function buildMetaDeck(params: {
  id: string;
  name: string;
  archetype: string;
  description: string;
  source: string;
  sourceLabel: string;
  cards: Array<[number, string]>;
}): LorcanaSavedDeck {
  const definitions: Record<string, LorcanaCardDefinition> = {};
  const entries = params.cards.map(([quantity, definitionId]) => {
    definitions[definitionId] = LORCANA_META_DEFINITIONS[definitionId];
    return { definitionId, quantity };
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
    entries,
    definitions,
    updatedAt: 0,
  };
}

export const LORCANA_META_DECKS: LorcanaSavedDeck[] = [
  buildMetaDeck({
   "id": "lorcana-meta-emerald-steel-evasive",
   "name": "Emerald/Steel Evasive (Esmeralda / Aço)",
   "archetype": "Tier 1 · Evasive",
   "description": "Meta Core Constructed: enxame de personagens baratos com Evasive questando todo turno, com Elinor premiando o time largo. Lista 7º lugar do DLC Tampa (18–20/12/2026, Donald Ye).",
   "source": "https://disneylorcana.com/en/news/2026/12/holder-tampa-challenge-recap/",
   "sourceLabel": "DLC Tampa · 18–20/12/2026 · Donald Ye (7º)",
   "cards": [
    [
     2,
     "lor-aladdin-doing-his-part"
    ],
    [
     3,
     "lor-angel-experiment-624"
    ],
    [
     3,
     "lor-angela-night-warrior"
    ],
    [
     2,
     "lor-bobby-zimuruski-spray-cheese-kid"
    ],
    [
     4,
     "lor-elinor-renowned-diplomat"
    ],
    [
     2,
     "lor-flash-efficient-clerk"
    ],
    [
     2,
     "lor-francine-eyeing-the-evidence"
    ],
    [
     2,
     "lor-gaetan-moliere-clever-burrower"
    ],
    [
     3,
     "lor-max-goof-rebellious-teen"
    ],
    [
     4,
     "lor-mushu-stealthy-dragon"
    ],
    [
     4,
     "lor-paradise-falls-exotic-destination"
    ],
    [
     4,
     "lor-pegasus-gift-for-hercules"
    ],
    [
     4,
     "lor-strength-of-a-raging-fire"
    ],
    [
     4,
     "lor-tod-all-alone"
    ],
    [
     4,
     "lor-touch-the-sky"
    ],
    [
     4,
     "lor-ursula-deceiver"
    ],
    [
     4,
     "lor-vixey-forest-friend"
    ],
    [
     4,
     "lor-white-rabbit-late-again"
    ],
    [
     1,
     "lor-woolter-jesse-bellwether-s-henchmen"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "lorcana-meta-amber-emerald-circle",
   "name": "Amber/Emerald Circle of Life (Âmbar / Esmeralda)",
   "archetype": "Tier 1 · Songs Control",
   "description": "Meta Core Constructed: songs limpam a mesa e Circle of Life (Sing Together) revive um personagem do descarte de graça. Lista 4º lugar do DLC Tampa (18–20/12/2026, Matthew Peddle).",
   "source": "https://disneylorcana.com/en/news/2026/12/holder-tampa-challenge-recap/",
   "sourceLabel": "DLC Tampa · 18–20/12/2026 · Matthew Peddle (4º)",
   "cards": [
    [
     4,
     "lor-akood-et-emuti"
    ],
    [
     2,
     "lor-aladdin-doing-his-part"
    ],
    [
     4,
     "lor-angel-siren-singer"
    ],
    [
     4,
     "lor-aurora-delightful-musician"
    ],
    [
     4,
     "lor-circle-of-life"
    ],
    [
     2,
     "lor-don-karnage-debonair-pirate"
    ],
    [
     4,
     "lor-malicious-mean-and-scary"
    ],
    [
     3,
     "lor-max-goof-chart-topper"
    ],
    [
     2,
     "lor-max-goof-karaoke-star"
    ],
    [
     4,
     "lor-max-goof-rebellious-teen"
    ],
    [
     4,
     "lor-meilin-lee-losing-control"
    ],
    [
     4,
     "lor-milo-thatch-getting-his-hands-dirty"
    ],
    [
     4,
     "lor-prince-phillip-vanquisher-of-foes"
    ],
    [
     4,
     "lor-strike-a-good-match"
    ],
    [
     3,
     "lor-to-wither-a-flower"
    ],
    [
     4,
     "lor-tod-clever-fox"
    ],
    [
     4,
     "lor-ursula-vanessa"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "lorcana-meta-amber-sapphire-detectives",
   "name": "Amber/Sapphire Detectives (Âmbar / Safira)",
   "archetype": "Tier 1 · Detectives",
   "description": "Meta Core Constructed: sinergia Detective — jogar 2 personagens por turno gera ramp e compra, e Judy Hopps - Lead Detective dá Alert e Resist +2 ao time. Lista 3º lugar do DLC Tampa (18–20/12/2026, Scott Page).",
   "source": "https://disneylorcana.com/en/news/2026/12/holder-tampa-challenge-recap/",
   "sourceLabel": "DLC Tampa · 18–20/12/2026 · Scott Page (3º)",
   "cards": [
    [
     4,
     "lor-besties-assemble"
    ],
    [
     2,
     "lor-daisy-duck-ghost-finder"
    ],
    [
     2,
     "lor-darkwing-duck-drake-mallard"
    ],
    [
     2,
     "lor-eilonwy-princess-of-llyr"
    ],
    [
     4,
     "lor-elisa-maza-hardworking-detective"
    ],
    [
     2,
     "lor-fangmeyer-icy-officer"
    ],
    [
     4,
     "lor-gaston-superior-archer"
    ],
    [
     4,
     "lor-grandmother-willow-ancient-advisor"
    ],
    [
     4,
     "lor-higgins-undercover-officer"
    ],
    [
     4,
     "lor-judy-hopps-always-vigilant"
    ],
    [
     4,
     "lor-judy-hopps-day-camp-instructor"
    ],
    [
     2,
     "lor-judy-hopps-helpful-officer"
    ],
    [
     4,
     "lor-judy-hopps-lead-detective"
    ],
    [
     1,
     "lor-judy-hopps-on-the-case"
    ],
    [
     4,
     "lor-judy-hopps-uncovering-clues"
    ],
    [
     2,
     "lor-mickey-mouse-expedition-leader"
    ],
    [
     3,
     "lor-mowgli-man-cub"
    ],
    [
     4,
     "lor-nick-wilde-providing-backup"
    ],
    [
     4,
     "lor-nick-wilde-toy-drive-officer"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "lorcana-meta-amber-amethyst-demona",
   "name": "Amber/Amethyst Midrange Demona (Âmbar / Ametista)",
   "archetype": "Tier 2 · Midrange (Demona)",
   "description": "Meta Core Constructed: curve-out com o personagem mais forte a cada turno; Demona exerce o time oponente ao entrar e a location Merlin’s Shop converte controle em lore. Lista campeã do DLC Tampa (18–20/12/2026, Jared Shorter).",
   "source": "https://disneylorcana.com/en/news/2026/12/holder-tampa-challenge-recap/",
   "sourceLabel": "DLC Tampa · 18–20/12/2026 · Jared Shorter (1º)",
   "cards": [
    [
     4,
     "lor-besties-assemble"
    ],
    [
     4,
     "lor-cheshire-cat-inexplicable"
    ],
    [
     2,
     "lor-dale-ready-for-his-shot"
    ],
    [
     3,
     "lor-demona-imperious-spellcaster"
    ],
    [
     4,
     "lor-demona-scourge-of-the-wyvern-clan"
    ],
    [
     3,
     "lor-gaston-superior-archer"
    ],
    [
     3,
     "lor-goliath-transformed-warrior"
    ],
    [
     4,
     "lor-grandmother-willow-ancient-advisor"
    ],
    [
     4,
     "lor-hades-looking-for-a-deal"
    ],
    [
     4,
     "lor-hamm-piggy-bank"
    ],
    [
     4,
     "lor-isis-vanderchill-ice-queen-of-st-canard"
    ],
    [
     4,
     "lor-lionheart-incumbent-mayor"
    ],
    [
     4,
     "lor-luisa-madrigal-pushing-through"
    ],
    [
     4,
     "lor-merlin-s-shop-and-smithy-magical-market"
    ],
    [
     2,
     "lor-mowgli-man-cub"
    ],
    [
     4,
     "lor-rafiki-mystical-fighter"
    ],
    [
     3,
     "lor-the-horseman-strikes"
    ]
   ]
  }),
  buildMetaDeck({
   "id": "lorcana-meta-amethyst-emerald-retro",
   "name": "Amethyst/Emerald Retro (Ametista / Esmeralda)",
   "archetype": "Tier 2 · Retro",
   "description": "Meta Core Constructed: Retro Evolution Device banisha um personagem seu para jogar de graça outro de custo até 2 maior; songs danificam a mesa para Prince Phillip limpar. Lista campeã do Comic Con Chattanooga CCQ (07/11/2026, Fungus).",
   "source": "https://inkdecks.com/lorcana-metagame/deck-dino-skin-code-fungus-10-off-529372",
   "sourceLabel": "Comic Con Chattanooga CCQ · 07/11/2026 · Fungus (1º)",
   "cards": [
    [
     4,
     "lor-don-karnage-khan-s-courier"
    ],
    [
     4,
     "lor-aladdin-doing-his-part"
    ],
    [
     4,
     "lor-elsa-exploring-the-unknown"
    ],
    [
     2,
     "lor-lenny-toy-binoculars"
    ],
    [
     4,
     "lor-tod-clever-fox"
    ],
    [
     4,
     "lor-aladdin-genie-mischievous-pals"
    ],
    [
     4,
     "lor-hades-looking-for-a-deal"
    ],
    [
     2,
     "lor-taran-magically-armed"
    ],
    [
     3,
     "lor-don-karnage-debonair-pirate"
    ],
    [
     4,
     "lor-milo-thatch-getting-his-hands-dirty"
    ],
    [
     4,
     "lor-prince-phillip-vanquisher-of-foes"
    ],
    [
     4,
     "lor-junior-woodchuck-guidebook"
    ],
    [
     4,
     "lor-retro-evolution-device"
    ],
    [
     4,
     "lor-strike-a-good-match"
    ],
    [
     4,
     "lor-malicious-mean-and-scary"
    ],
    [
     3,
     "lor-to-wither-a-flower"
    ],
    [
     2,
     "lor-everyone-knows-juanita"
    ]
   ]
  }),
];

export function getLorcanaMetaDeckById(id: string): LorcanaSavedDeck | undefined {
  return LORCANA_META_DECKS.find((d) => d.id === id);
}
