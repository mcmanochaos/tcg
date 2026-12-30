import { GUNDAM_ABILITIES } from './effects.ts';
import type { GundamCardDefinition, GundamSavedDeck } from './types.ts';

/**
* The 5 meta decks (GD06 format, Dec 2026), transcribed from tournament
* lists — no starter decks. Card data audited against the gcg-api bulk
* dataset (scraped from Bandai's official card list); see
* __tests__/cardData.test.ts. Each deck records its source list.
*/

const RAW_DEFINITIONS: Record<string, GundamCardDefinition> = {
 "GD05-069": {
  "code": "GD05-069",
  "name": "Gundam Maxter",
  "type": "unit",
  "color": "White",
  "level": 3,
  "cost": 2,
  "ap": 3,
  "hp": 2,
  "traits": [
   "MF",
   "Shuffle Alliance"
  ],
  "linkRefs": [
   "Chibodee Crocket"
  ],
  "keywords": [],
  "timings": [
   "During Link",
   "Attack",
   "Main"
  ],
  "effectText": "During your turn, when this Unit destroys an enemy Unit with battle damage, look at the top 4 cards of your deck. You may reveal 1 (Special Move) Command card among them and add it to your hand. Return the remaining cards randomly to the bottom of your deck.\n【During Link】【Attack】Activate 【Main】 on the card paired with this Unit.",
  "imageUrl": "/api/gundam/image/GD05-069",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-069",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "R"
 },
 "GD06-064": {
  "code": "GD06-064",
  "name": "Altron Gundam (EW)",
  "type": "unit",
  "color": "White",
  "level": 3,
  "cost": 3,
  "ap": 3,
  "hp": 4,
  "traits": [
   "G Team",
   "Mariemaia Army"
  ],
  "linkRefs": [
   "Chang Wufei"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)\nWhile an enemy Unit that is Lv.5 or higher is in play, this Unit gets AP+3.",
  "imageUrl": "/api/gundam/image/GD06-064",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-064",
  "sourceTitle": "Mobile Suit Gundam Wing: Endless Waltz",
  "rarity": "LR"
 },
 "GD05-066": {
  "code": "GD05-066",
  "name": "Shining Gundam",
  "type": "unit",
  "color": "White",
  "level": 4,
  "cost": 3,
  "ap": 3,
  "hp": 4,
  "traits": [
   "MF",
   "Shuffle Alliance"
  ],
  "linkRefs": [
   "Domon Kasshu"
  ],
  "keywords": [],
  "timings": [
   "Deploy",
   "Attack",
   "Once per Turn"
  ],
  "effectText": "【Deploy】You may choose 2 (MF) Unit cards from your trash. Exile them from the game. If you do, choose 1 (Special Move) Command card from your trash. Add it to your hand.\n【Attack】【Once per Turn】Choose 1 of your rested Resources. Set it as active.",
  "imageUrl": "/api/gundam/image/GD05-066",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-066",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "LR"
 },
 "GD05-072": {
  "code": "GD05-072",
  "name": "Rising Gundam",
  "type": "unit",
  "color": "White",
  "level": 4,
  "cost": 3,
  "ap": 4,
  "hp": 3,
  "traits": [
   "MF"
  ],
  "linkRefs": [
   "Gundam Fighter"
  ],
  "keywords": [],
  "timings": [
   "When Linked"
  ],
  "effectText": "【When Linked】Choose 1 enemy Unit with 4 or less HP. Rest it.",
  "imageUrl": "/api/gundam/image/GD05-072",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-072",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "U"
 },
 "GD04-068": {
  "code": "GD04-068",
  "name": "Silver Bullet",
  "type": "unit",
  "color": "White",
  "level": 5,
  "cost": 3,
  "ap": 4,
  "hp": 4,
  "traits": [
   "Civilian"
  ],
  "linkRefs": [
   "Gael Chan"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)\nWhen this Unit receives effect damage from an enemy, reduce it by 3.",
  "imageUrl": "/api/gundam/image/GD04-068",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD04-068",
  "sourceTitle": "Mobile Suit Gundam Unicorn",
  "rarity": "R"
 },
 "GD05-033": {
  "code": "GD05-033",
  "name": "Master Gundam",
  "type": "unit",
  "color": "Red",
  "level": 7,
  "cost": 5,
  "ap": 5,
  "hp": 5,
  "traits": [
   "MF",
   "DG Cells"
  ],
  "linkRefs": [
   "Master Asia"
  ],
  "keywords": [],
  "timings": [
   "Attack"
  ],
  "effectText": "【Attack】You may choose 2 (Special Move) Command cards from your trash. Exile them from the game. If you do, deal 5 damage to the first card in your opponent's shield area.",
  "imageUrl": "/api/gundam/image/GD05-033",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-033",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "LR"
 },
 "GD06-033": {
  "code": "GD06-033",
  "name": "ZZ Gundam",
  "type": "unit",
  "color": "Red",
  "level": 9,
  "cost": 8,
  "ap": 7,
  "hp": 7,
  "traits": [
   "AEUG",
   "Gundam Team"
  ],
  "linkRefs": [
   "Judau Ashta"
  ],
  "keywords": [],
  "timings": [
   "Deploy"
  ],
  "effectText": "When your (AEUG) cards deal damage to enemy Units, increase the damage dealt by 1.\n【Deploy】Deal 2 damage to all enemy Units.",
  "imageUrl": "/api/gundam/image/GD06-033",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-033",
  "sourceTitle": "Mobile Suit Gundam ZZ",
  "rarity": "LR"
 },
 "GD05-097": {
  "code": "GD05-097",
  "name": "Domon Kasshu",
  "type": "pilot",
  "color": "White",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Gundam Fighter",
   "Shuffle Alliance"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Paired",
   "Main"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Paired】Draw 1. Then, discard 1. If you discard a (Special Move) Command card with this effect, you may activate its 【Main】.",
  "imageUrl": "/api/gundam/image/GD05-097",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-097",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "R",
  "apBonus": 2,
  "hpBonus": 1
 },
 "GD05-089": {
  "code": "GD05-089",
  "name": "Master Asia",
  "type": "pilot",
  "color": "Red",
  "level": 6,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Gundam Fighter"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "During Link",
   "Attack",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Add this card to your hand. If there are 3 or more (MF) cards in your trash, you may deploy it as an (AP3・HP3) Unit instead. (Don't treat it as a Pilot.)\n【During Link】【Attack】If you have activated a (Special Move) Command card's 【Main】/【Action】 during this turn, choose 1 enemy Unit. Deal 2 damage to it.",
  "imageUrl": "/api/gundam/image/GD05-089",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-089",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "LR",
  "apBonus": 2,
  "hpBonus": 2
 },
 "GD05-111": {
  "code": "GD05-111",
  "name": "Airframe​ Seizure",
  "type": "command",
  "color": "Red",
  "level": 1,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Main"
  ],
  "effectText": "【Main】Discard 1. If you do, draw 2.",
  "imageUrl": "/api/gundam/image/GD05-111",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-111",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "U"
 },
 "GD01-118": {
  "code": "GD01-118",
  "name": "Overflowing Affection",
  "type": "command",
  "color": "White",
  "level": 2,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Main"
  ],
  "effectText": "【Main】Draw 2. Then, discard 1.",
  "imageUrl": "/api/gundam/image/GD01-118",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-118",
  "sourceTitle": "Mobile Suit Gundam SEED",
  "rarity": "U"
 },
 "GD05-121": {
  "code": "GD05-121",
  "name": "Cyclone Punch",
  "type": "command",
  "color": "White",
  "level": 3,
  "cost": 1,
  "ap": 1,
  "hp": 1,
  "traits": [
   "Gundam Fighter",
   "Shuffle Alliance",
   "Special Move"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Main"
  ],
  "effectText": "【Main】Choose 1 enemy Unit. It gets AP-2 during this turn. After activating this card's 【Main】, you may pair this card from your trash with one of your (MF) Units.\n【Pilot】[Chibodee Crocket]",
  "imageUrl": "/api/gundam/image/GD05-121",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-121",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "C"
 },
 "GD05-110": {
  "code": "GD05-110",
  "name": "Darkness Finger",
  "type": "command",
  "color": "Red",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Special Move"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Activate this card's 【Main】.\n【Main】/【Action】Choose 1 enemy Unit. Deal 2 damage to it. Then, if you have a Unit with \"Master Gundam\" in its card name in play, draw 1.",
  "imageUrl": "/api/gundam/image/GD05-110",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-110",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "R"
 },
 "GD05-120": {
  "code": "GD05-120",
  "name": "Shining Finger",
  "type": "command",
  "color": "White",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Shuffle Alliance",
   "Special Move"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "first_strike"
   }
  ],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【Main】/【Action】Choose 1 enemy Unit with 4 or less HP. Rest it. Then, you may choose 1 of your Units with \"Shining Gundam\" in its card name. It gets <First Strike> during this turn.\n\n(While this Unit is attacking, it deals damage before the enemy Unit.)",
  "imageUrl": "/api/gundam/image/GD05-120",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-120",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "U"
 },
 "GD05-128": {
  "code": "GD05-128",
  "name": "Gundam Fight",
  "type": "base",
  "color": "Red",
  "level": 3,
  "cost": 1,
  "ap": null,
  "hp": 5,
  "traits": [
   "Stronghold"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy",
   "Activate",
   "Main"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand.\n\n【Activate･Main】Rest this Base：If a friendly (MF) Link Unit is in play, choose 1 friendly Unit. It gets AP+2 during this turn.",
  "imageUrl": "/api/gundam/image/GD05-128",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-128",
  "sourceTitle": "Mobile Fighter G Gundam",
  "rarity": "C"
 },
 "GD01-066": {
  "code": "GD01-066",
  "name": "Justice Gundam",
  "type": "unit",
  "color": "White",
  "level": 7,
  "cost": 5,
  "ap": 5,
  "hp": 5,
  "traits": [
   "Triple Ship Alliance"
  ],
  "linkRefs": [
   "Athrun Zala"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [
   "Deploy",
   "During Pair",
   "Attack"
  ],
  "effectText": "【Deploy】Deploy 1 [Fatum-00]((Triple Ship Alliance)･AP2･HP2･<Blocker>) Unit token.\n【During Pair】【Attack】Choose 1 of your (Triple Ship Alliance) Unit tokens. It may attack on the turn it is deployed.",
  "imageUrl": "/api/gundam/image/GD01-066",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-066",
  "sourceTitle": "Mobile Suit Gundam SEED",
  "rarity": "LR"
 },
 "GD04-077": {
  "code": "GD04-077",
  "name": "Flat (Militia)",
  "type": "unit",
  "color": "White",
  "level": 3,
  "cost": 2,
  "ap": 2,
  "hp": 4,
  "traits": [
   "Militia"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)",
  "imageUrl": "/api/gundam/image/GD04-077",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD04-077",
  "sourceTitle": "∀ Gundam",
  "rarity": "C"
 },
 "GD05-002": {
  "code": "GD05-002",
  "name": "Strike Freedom Gundam",
  "type": "unit",
  "color": "Blue",
  "level": 8,
  "cost": 6,
  "ap": 5,
  "hp": 6,
  "traits": [
   "Orb"
  ],
  "linkRefs": [
   "Kira Yamato"
  ],
  "keywords": [],
  "timings": [
   "Deploy",
   "During Pair",
   "Attack"
  ],
  "effectText": "【Deploy】 Choose 1 to 2 of your Units. During this turn, when they destroy an enemy card with battle damage, draw 1.\n【During Pair】【Attack】You may discard 2. If you do, choose 1 enemy Unit with the lowest Lv. Return it to the bottom of its owner's deck.",
  "imageUrl": "/api/gundam/image/GD05-002",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-002",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "LR"
 },
 "GD05-010": {
  "code": "GD05-010",
  "name": "Kira's Strike Rouge",
  "type": "unit",
  "color": "Blue",
  "level": 4,
  "cost": 2,
  "ap": 3,
  "hp": 4,
  "traits": [
   "Orb"
  ],
  "linkRefs": [
   "Kira Yamato",
   "Orb"
  ],
  "keywords": [],
  "timings": [],
  "effectText": "-",
  "imageUrl": "/api/gundam/image/GD05-010",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-010",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "U"
 },
 "GD06-002": {
  "code": "GD06-002",
  "name": "Infinite Justice Gundam",
  "type": "unit",
  "color": "Blue",
  "level": 7,
  "cost": 6,
  "ap": 5,
  "hp": 5,
  "traits": [
   "Orb"
  ],
  "linkRefs": [
   "Athrun Zala"
  ],
  "keywords": [],
  "timings": [
   "Once per Turn",
   "Deploy"
  ],
  "effectText": "【Once per Turn】During your turn, when this Unit destroys an enemy card with battle damage, choose 1 of your (Orb) Units. It recovers 3 HP.\n【Deploy】You may choose 3 Unit cards from your trash. Exile them from the game. If you do, choose 1 active enemy Unit. Return it to its owner's hand.",
  "imageUrl": "/api/gundam/image/GD06-002",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-002",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "LR"
 },
 "GD06-077": {
  "code": "GD06-077",
  "name": "Cannon Illfuto",
  "type": "unit",
  "color": "White",
  "level": 3,
  "cost": 2,
  "ap": 3,
  "hp": 3,
  "traits": [
   "Dianna Counter"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)",
  "imageUrl": "/api/gundam/image/GD06-077",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-077",
  "sourceTitle": "∀ Gundam",
  "rarity": "C"
 },
 "ST04-001": {
  "code": "ST04-001",
  "name": "Aile Strike Gundam",
  "type": "unit",
  "color": "White",
  "level": 5,
  "cost": 4,
  "ap": 4,
  "hp": 4,
  "traits": [
   "Earth Alliance"
  ],
  "linkRefs": [
   "Kira Yamato"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [
   "When Paired"
  ],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)\n【When Paired･Lv.4 or Higher Pilot】Choose 1 enemy Unit with 4 or less HP. Return it to its owner's hand.",
  "imageUrl": "/api/gundam/image/ST04-001",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST04-001",
  "sourceTitle": "Mobile Suit Gundam SEED",
  "rarity": "LR"
 },
 "GD05-081": {
  "code": "GD05-081",
  "name": "Kira Yamato",
  "type": "pilot",
  "color": "Blue",
  "level": 5,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Orb",
   "Coordinator"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Linked"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Linked】If this is an (Orb)/(Triple Ship Alliance) Unit, draw 1.",
  "imageUrl": "/api/gundam/image/GD05-081",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-081",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "R",
  "apBonus": 2,
  "hpBonus": 2
 },
 "GD06-082": {
  "code": "GD06-082",
  "name": "Athrun Zala",
  "type": "pilot",
  "color": "Blue",
  "level": 5,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Orb",
   "Coordinator"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Paired"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Paired】Choose 1 rested enemy Unit. Deal 1 damage to it.",
  "imageUrl": "/api/gundam/image/GD06-082",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-082",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "U",
  "apBonus": 2,
  "hpBonus": 2
 },
 "ST04-010": {
  "code": "ST04-010",
  "name": "Kira Yamato",
  "type": "pilot",
  "color": "White",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Earth Alliance",
   "Coordinator"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Attack"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【Attack】Choose 1 enemy Unit. It gets AP-2 during this battle.",
  "imageUrl": "/api/gundam/image/ST04-010",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST04-010",
  "sourceTitle": "Mobile Suit Gundam SEED",
  "rarity": "C",
  "apBonus": 2,
  "hpBonus": 1
 },
 "GD01-100": {
  "code": "GD01-100",
  "name": "A Show of Resolve",
  "type": "command",
  "color": "Blue",
  "level": 4,
  "cost": 3,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Main"
  ],
  "effectText": "【Main】Draw 2.",
  "imageUrl": "/api/gundam/image/GD01-100",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-100",
  "sourceTitle": "Mobile Suit Gundam Unicorn",
  "rarity": "U"
 },
 "GD06-120": {
  "code": "GD06-120",
  "name": "Hoping for Peace",
  "type": "command",
  "color": "White",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Choose 1 enemy Unit with 5 or less HP. Rest it.\n【Main】/【Action】Choose 1 enemy Unit. Rest it.",
  "imageUrl": "/api/gundam/image/GD06-120",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-120",
  "sourceTitle": "Mobile Suit Gundam Wing: Endless Waltz",
  "rarity": "C"
 },
 "GD02-129": {
  "code": "GD02-129",
  "name": "Argama",
  "type": "base",
  "color": "White",
  "level": 3,
  "cost": 1,
  "ap": null,
  "hp": 5,
  "traits": [
   "AEUG",
   "Warship"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand.\n\nThis Base can't receive enemy effect damage.",
  "imageUrl": "/api/gundam/image/GD02-129",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD02-129",
  "sourceTitle": "Mobile Suit Z Gundam",
  "rarity": "R"
 },
 "GD06-130": {
  "code": "GD06-130",
  "name": "Soleil",
  "type": "base",
  "color": "White",
  "level": 5,
  "cost": 1,
  "ap": null,
  "hp": 6,
  "traits": [
   "Dianna Counter",
   "Warship"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand. Then, choose 1 enemy Unit with no paired Pilot. Reduce its AP by an amount equal to the number of friendly (Dianna Counter)/(Militia) Units during this turn.",
  "imageUrl": "/api/gundam/image/GD06-130",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-130",
  "sourceTitle": "∀ Gundam",
  "rarity": "U"
 },
 "GD02-055": {
  "code": "GD02-055",
  "name": "Gundam Gusion Rebake",
  "type": "unit",
  "color": "Purple",
  "level": 5,
  "cost": 4,
  "ap": 3,
  "hp": 5,
  "traits": [
   "Tekkadan",
   "Gundam Frame"
  ],
  "linkRefs": [
   "Akihiro Altland"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [
   "Deploy"
  ],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)\n【Deploy】Choose 1 of your Units and 1 enemy Unit. Deal 1 damage to them.",
  "imageUrl": "/api/gundam/image/GD02-055",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD02-055",
  "sourceTitle": "Mobile Suit Gundam IRON-BLOODED ORPHANS",
  "rarity": "LR"
 },
 "GD03-056": {
  "code": "GD03-056",
  "name": "Gundam Barbatos Adapt",
  "type": "unit",
  "color": "Purple",
  "level": 4,
  "cost": 2,
  "ap": 2,
  "hp": 4,
  "traits": [
   "Tekkadan",
   "Gundam Frame"
  ],
  "linkRefs": [
   "Mikazuki Augus"
  ],
  "keywords": [],
  "timings": [
   "Deploy"
  ],
  "effectText": "【Deploy】Choose 1 of your Units and 1 enemy Unit. Deal 1 damage to them.",
  "imageUrl": "/api/gundam/image/GD03-056",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD03-056",
  "sourceTitle": "Mobile Suit Gundam IRON-BLOODED ORPHANS",
  "rarity": "R"
 },
 "GD04-017": {
  "code": "GD04-017",
  "name": "Zeong",
  "type": "unit",
  "color": "Green",
  "level": 6,
  "cost": 5,
  "ap": 4,
  "hp": 3,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [
   "Char Aznable"
  ],
  "keywords": [],
  "timings": [
   "When Paired",
   "Destroyed"
  ],
  "effectText": "【When Paired･(Newtype) Pilot】Deploy 2 [Wire-Guided Arm]((Zeon)･AP2･HP1・This Unit can't be paired with a Pilot) Unit tokens.\n【Destroyed】Deploy 1 rested [Zeong (Head)]((Zeon)･AP3･HP1) Unit token.",
  "imageUrl": "/api/gundam/image/GD04-017",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD04-017",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "LR"
 },
 "GD05-049": {
  "code": "GD05-049",
  "name": "Sazabi",
  "type": "unit",
  "color": "Purple",
  "level": 7,
  "cost": 5,
  "ap": 5,
  "hp": 5,
  "traits": [
   "Neo Zeon"
  ],
  "linkRefs": [
   "Char Aznable"
  ],
  "keywords": [
   {
    "keyword": "suppression"
   }
  ],
  "timings": [
   "Attack"
  ],
  "effectText": "<Suppression> (Damage to Shields by an attack is dealt to the first 2 cards simultaneously.)\n【Attack】You may choose 1 of your Units. Destroy it. If you do, all enemy players each choose 1 of their non-battling Units. Destroy them.",
  "imageUrl": "/api/gundam/image/GD05-049",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-049",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "LR"
 },
 "GD06-050": {
  "code": "GD06-050",
  "name": "Legend Gundam",
  "type": "unit",
  "color": "Purple",
  "level": 6,
  "cost": 5,
  "ap": 4,
  "hp": 5,
  "traits": [
   "ZAFT",
   "Minerva Squad"
  ],
  "linkRefs": [
   "Rey Za Burrel"
  ],
  "keywords": [],
  "timings": [
   "Deploy"
  ],
  "effectText": "While you have a (ZAFT) Link Unit in play, this card in your trash gets Lv. -3 and cost -3.\n【Deploy】Choose 1 enemy Unit that is Lv.3 or lower. Destroy it. If you deploy this Unit from your trash, choose 1 to 2 enemy Units that are Lv.3 or lower instead.",
  "imageUrl": "/api/gundam/image/GD06-050",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-050",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "LR"
 },
 "GD06-053": {
  "code": "GD06-053",
  "name": "Xavier's Gyan Hakuji-Packs (GQ)",
  "type": "unit",
  "color": "Purple",
  "level": 5,
  "cost": 3,
  "ap": 4,
  "hp": 4,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [
   "Xavier Olivette"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [
   "Destroyed"
  ],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)\n【Destroyed】Choose 1 of your Resources. Set it as active.",
  "imageUrl": "/api/gundam/image/GD06-053",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-053",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "R"
 },
 "GD06-062": {
  "code": "GD06-062",
  "name": "Gyan Hakuji-Packs (GQ)",
  "type": "unit",
  "color": "Purple",
  "level": 3,
  "cost": 2,
  "ap": 4,
  "hp": 3,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "-",
  "imageUrl": "/api/gundam/image/GD06-062",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-062",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "C"
 },
 "ST03-006": {
  "code": "ST03-006",
  "name": "Char's Zaku Ⅱ",
  "type": "unit",
  "color": "Green",
  "level": 3,
  "cost": 2,
  "ap": 3,
  "hp": 2,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [
   "Char Aznable"
  ],
  "keywords": [],
  "timings": [
   "Destroyed"
  ],
  "effectText": "【Destroyed】Look at the top 3 cards of your deck. You may reveal 1 (Zeon)/(Neo Zeon) Unit card among them and add it to your hand. Return the remaining cards randomly to the bottom of your deck.",
  "imageUrl": "/api/gundam/image/ST03-006",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST03-006",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "LR"
 },
 "ST03-008": {
  "code": "ST03-008",
  "name": "Zaku Ⅱ",
  "type": "unit",
  "color": "Green",
  "level": 2,
  "cost": 1,
  "ap": 1,
  "hp": 2,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Attack"
  ],
  "effectText": "【Attack】This Unit gets AP+2 during this turn.",
  "imageUrl": "/api/gundam/image/ST03-008",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST03-008",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "C"
 },
 "ST13-001": {
  "code": "ST13-001",
  "name": "Qubeley",
  "type": "unit",
  "color": "Green",
  "level": 7,
  "cost": 5,
  "ap": 5,
  "hp": 5,
  "traits": [
   "Neo Zeon"
  ],
  "linkRefs": [
   "Haman Karn"
  ],
  "keywords": [],
  "timings": [
   "Once per Turn",
   "Activate",
   "Main"
  ],
  "effectText": "【Once per Turn】During your turn, when you pair a Pilot with one of your Units, deploy 1 to 2 [Bit / Funnel]((Long-Range Weapon)･AP2･HP2･This Unit can't be paired with a Pilot or attack) Unit tokens.\n【Activate･Main】【Once per Turn】①：Choose 1 of your Unit tokens and 1 enemy Unit. Begin a battle between them and only perform the damage step.",
  "imageUrl": "/api/gundam/image/ST13-001",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST13-001",
  "sourceTitle": "Mobile Suit Z Gundam",
  "rarity": "LR"
 },
 "GD05-093": {
  "code": "GD05-093",
  "name": "Char Aznable",
  "type": "pilot",
  "color": "Purple",
  "level": 5,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Neo Zeon",
   "Newtype"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Linked"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Linked】You may choose 1 (Neo Zeon) Base card from your trash. Deploy it.",
  "imageUrl": "/api/gundam/image/GD05-093",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-093",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "R",
  "apBonus": 2,
  "hpBonus": 2
 },
 "ST03-011": {
  "code": "ST03-011",
  "name": "Char Aznable",
  "type": "pilot",
  "color": "Green",
  "level": 3,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Zeon",
   "Newtype"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "high_maneuver"
   }
  ],
  "timings": [
   "Burst",
   "Attack"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【Attack】During this turn, this Unit gets AP+1 and, if it is a Link Unit, it gains <High-Maneuver>.\n\n(This Unit can't be blocked.)",
  "imageUrl": "/api/gundam/image/ST03-011",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST03-011",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "C",
  "apBonus": 1,
  "hpBonus": 1
 },
 "ST05-010": {
  "code": "ST05-010",
  "name": "Mikazuki Augus",
  "type": "pilot",
  "color": "Purple",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Tekkadan",
   "Alaya-Vijnana"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Paired"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Paired】Choose 1 of your Units and 1 enemy Unit. Deal 1 damage to them.",
  "imageUrl": "/api/gundam/image/ST05-010",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST05-010",
  "sourceTitle": "Mobile Suit Gundam IRON-BLOODED ORPHANS",
  "rarity": "C",
  "apBonus": 2,
  "hpBonus": 1
 },
 "ST13-011": {
  "code": "ST13-011",
  "name": "Haman Karn",
  "type": "pilot",
  "color": "Green",
  "level": 6,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Neo Zeon",
   "Newtype"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Paired"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Paired】Look at the top 5 cards of your deck. You may reveal 1 Pilot card whose Lv. is equal to or lower than this Unit among them and add it to your hand. Return the remaining cards randomly to the bottom of your deck.",
  "imageUrl": "/api/gundam/image/ST13-011",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST13-011",
  "sourceTitle": "Mobile Suit Z Gundam",
  "rarity": "C",
  "apBonus": 2,
  "hpBonus": 2
 },
 "GD05-114": {
  "code": "GD05-114",
  "name": "Widespread Annihilation",
  "type": "command",
  "color": "Purple",
  "level": 6,
  "cost": 6,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Main"
  ],
  "effectText": "【Main】Destroy all Units that are Lv.4 or lower.",
  "imageUrl": "/api/gundam/image/GD05-114",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-114",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "R"
 },
 "GD05-129": {
  "code": "GD05-129",
  "name": "Axis",
  "type": "base",
  "color": "Purple",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": 6,
  "traits": [
   "Neo Zeon",
   "Stronghold"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy",
   "Activate",
   "Main"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand.\n\n【Activate･Main】Rest this Base：If one of your Units has been destroyed by one of your (Neo Zeon) card's effects during this turn, deploy 1 (Neo Zeon) Unit card that is Lv.3 or lower from your hand.",
  "imageUrl": "/api/gundam/image/GD05-129",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-129",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "R"
 },
 "GD05-017": {
  "code": "GD05-017",
  "name": "Nu Gundam",
  "type": "unit",
  "color": "Green",
  "level": 7,
  "cost": 5,
  "ap": 5,
  "hp": 5,
  "traits": [
   "Earth Federation",
   "Londo Bell"
  ],
  "linkRefs": [
   "Amuro Ray"
  ],
  "keywords": [
   {
    "keyword": "breach",
    "value": 5
   }
  ],
  "timings": [
   "When Paired"
  ],
  "effectText": "<Breach 5> (During your turn, when this Unit destroys an enemy Unit with battle damage, deal the specified amount of damage to the first card in that opponent's shield area.)\n【When Paired】You may choose 3 (Londo Bell) cards from your trash. Exile them from the game. If you do, choose 1 enemy Unit. Begin a battle between this Unit and it and only perform the damage step.",
  "imageUrl": "/api/gundam/image/GD05-017",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-017",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "LR"
 },
 "GD05-019": {
  "code": "GD05-019",
  "name": "Re-GZ",
  "type": "unit",
  "color": "Green",
  "level": 4,
  "cost": 3,
  "ap": 4,
  "hp": 2,
  "traits": [
   "Earth Federation",
   "Londo Bell"
  ],
  "linkRefs": [
   "Amuro Ray",
   "Londo Bell"
  ],
  "keywords": [],
  "timings": [
   "Destroyed"
  ],
  "effectText": "【Destroyed】Look at the top 3 cards of your deck. You may reveal 1 (Londo Bell) Unit card among them and add it to your hand. Return the remaining cards randomly to the bottom of your deck.",
  "imageUrl": "/api/gundam/image/GD05-019",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-019",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "R"
 },
 "GD05-027": {
  "code": "GD05-027",
  "name": "Jegan",
  "type": "unit",
  "color": "Green",
  "level": 2,
  "cost": 1,
  "ap": 2,
  "hp": 2,
  "traits": [
   "Earth Federation",
   "Londo Bell"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "-",
  "imageUrl": "/api/gundam/image/GD05-027",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-027",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "C"
 },
 "GD05-029": {
  "code": "GD05-029",
  "name": "Kayra's Re-GZ",
  "type": "unit",
  "color": "Green",
  "level": 3,
  "cost": 2,
  "ap": 3,
  "hp": 3,
  "traits": [
   "Earth Federation",
   "Londo Bell"
  ],
  "linkRefs": [
   "Kayra Su"
  ],
  "keywords": [],
  "timings": [
   "Deploy"
  ],
  "effectText": "【Deploy】Look at the top card of your deck. Return it to the top or bottom of your deck.",
  "imageUrl": "/api/gundam/image/GD05-029",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-029",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "C"
 },
 "GD01-030": {
  "code": "GD01-030",
  "name": "Rick Dom",
  "type": "unit",
  "color": "Green",
  "level": 3,
  "cost": 2,
  "ap": 3,
  "hp": 3,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "breach",
    "value": 2
   }
  ],
  "timings": [],
  "effectText": "<Breach 2> (When this Unit's attack destroys an enemy Unit, deal the specified amount of damage to the first card in that opponent's shield area.)",
  "imageUrl": "/api/gundam/image/GD01-030",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-030",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "U"
 },
 "GD06-025": {
  "code": "GD06-025",
  "name": "Re-GZ",
  "type": "unit",
  "color": "Green",
  "level": 4,
  "cost": 2,
  "ap": 3,
  "hp": 4,
  "traits": [
   "Earth Federation",
   "Londo Bell"
  ],
  "linkRefs": [
   "Londo Bell"
  ],
  "keywords": [],
  "timings": [],
  "effectText": "-",
  "imageUrl": "/api/gundam/image/GD06-025",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-025",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "U"
 },
 "ST01-001": {
  "code": "ST01-001",
  "name": "Gundam",
  "type": "unit",
  "color": "Blue",
  "level": 4,
  "cost": 3,
  "ap": 3,
  "hp": 4,
  "traits": [
   "Earth Federation",
   "White Base Team"
  ],
  "linkRefs": [
   "Amuro Ray"
  ],
  "keywords": [
   {
    "keyword": "repair",
    "value": 2
   }
  ],
  "timings": [
   "During Pair"
  ],
  "effectText": "<Repair 2> (At the end of your turn, this Unit recovers the specified number of HP.)\n【During Pair】During your turn, all your Units get AP+1.",
  "imageUrl": "/api/gundam/image/ST01-001",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST01-001",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "LR"
 },
 "GD01-008": {
  "code": "GD01-008",
  "name": "Guntank",
  "type": "unit",
  "color": "Blue",
  "level": 2,
  "cost": 1,
  "ap": 1,
  "hp": 2,
  "traits": [
   "Earth Federation",
   "White Base Team"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Deploy"
  ],
  "effectText": "【Deploy】Choose 1 rested enemy Unit. Deal 1 damage to it.",
  "imageUrl": "/api/gundam/image/GD01-008",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-008",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "U"
 },
 "GD01-018": {
  "code": "GD01-018",
  "name": "ReZEL",
  "type": "unit",
  "color": "Blue",
  "level": 3,
  "cost": 2,
  "ap": 4,
  "hp": 3,
  "traits": [
   "Earth Federation"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "-",
  "imageUrl": "/api/gundam/image/GD01-018",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-018",
  "sourceTitle": "Mobile Suit Gundam Unicorn",
  "rarity": "C"
 },
 "GD05-085": {
  "code": "GD05-085",
  "name": "Amuro Ray",
  "type": "pilot",
  "color": "Green",
  "level": 5,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Earth Federation",
   "Londo Bell",
   "Newtype"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst"
  ],
  "effectText": "【Burst】Add this card to your hand.\nDuring your turn, when this Unit destroys an enemy Unit with battle damage, this Unit recovers 2 HP.",
  "imageUrl": "/api/gundam/image/GD05-085",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-085",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "R",
  "apBonus": 2,
  "hpBonus": 2
 },
 "ST01-010": {
  "code": "ST01-010",
  "name": "Amuro Ray",
  "type": "pilot",
  "color": "Blue",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Earth Federation",
   "White Base Team",
   "Newtype"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "When Paired"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【When Paired】Choose 1 enemy Unit with 5 or less HP. Rest it.",
  "imageUrl": "/api/gundam/image/ST01-010",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST01-010",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "C",
  "apBonus": 2,
  "hpBonus": 1
 },
 "GD05-086": {
  "code": "GD05-086",
  "name": "Kayra Su",
  "type": "pilot",
  "color": "Green",
  "level": 3,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Earth Federation",
   "Londo Bell"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "During Link"
  ],
  "effectText": "【Burst】Add this card to your hand.\n【During Link】Enemy Units other than Link Units choose this rested Unit as their attack target if possible when attacking.",
  "imageUrl": "/api/gundam/image/GD05-086",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-086",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "U",
  "apBonus": 1,
  "hpBonus": 1
 },
 "GD05-105": {
  "code": "GD05-105",
  "name": "Exclusively Defense-Oriented Policy",
  "type": "command",
  "color": "Blue",
  "level": 2,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Activate this card's 【Main】.\n【Main】/【Action】Choose 1 enemy Unit that is Lv.3 or lower. Return it to its owner's hand.",
  "imageUrl": "/api/gundam/image/GD05-105",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-105",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "C"
 },
 "GD05-125": {
  "code": "GD05-125",
  "name": "Ra Cailum",
  "type": "base",
  "color": "Green",
  "level": 3,
  "cost": 1,
  "ap": null,
  "hp": 5,
  "traits": [
   "Earth Federation",
   "Londo Bell",
   "Warship"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy",
   "Activate",
   "Main"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand.\n\n【Activate･Main】Rest this Base：Choose 1 friendly (Londo Bell) Unit. During this turn, when it receives enemy damage, reduce it by 1.",
  "imageUrl": "/api/gundam/image/GD05-125",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-125",
  "sourceTitle": "Mobile Suit Gundam: Char's Counterattack",
  "rarity": "U"
 },
 "ST02-016": {
  "code": "ST02-016",
  "name": "Corsica Base",
  "type": "base",
  "color": "Blue",
  "level": 3,
  "cost": 3,
  "ap": null,
  "hp": 5,
  "traits": [
   "OZ",
   "Stronghold"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand. Then, if it is your turn, deploy 1 [Tallgeese]((OZ)･AP4･HP2) Unit token. If it is your turn and a card with \"Corsica Base\" in its card name is in your trash, deploy 2 [Leo]((OZ)･AP1･HP1) Unit tokens instead.",
  "imageUrl": "/api/gundam/image/ST02-016",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST02-016",
  "sourceTitle": "Mobile Suit Gundam Wing",
  "rarity": "C"
 },
 "GD04-016": {
  "code": "GD04-016",
  "name": "Zoloat (League Militaire)",
  "type": "unit",
  "color": "Blue",
  "level": 2,
  "cost": 2,
  "ap": 3,
  "hp": 2,
  "traits": [
   "League Militaire"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)\nThis Unit can't choose the enemy player as its attack target.",
  "imageUrl": "/api/gundam/image/GD04-016",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD04-016",
  "sourceTitle": "Mobile Suit V Gundam",
  "rarity": "C"
 },
 "GD05-005": {
  "code": "GD05-005",
  "name": "Strike Rouge (Ootori)",
  "type": "unit",
  "color": "Blue",
  "level": 4,
  "cost": 3,
  "ap": 3,
  "hp": 4,
  "traits": [
   "Orb"
  ],
  "linkRefs": [
   "Orb"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)",
  "imageUrl": "/api/gundam/image/GD05-005",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD05-005",
  "sourceTitle": "Mobile Suit Gundam SEED DESTINY",
  "rarity": "R"
 },
 "GD06-003": {
  "code": "GD06-003",
  "name": "GQuuuuuuX (Omega Psycommu Released)",
  "type": "unit",
  "color": "Blue",
  "level": 6,
  "cost": 4,
  "ap": 2,
  "hp": 5,
  "traits": [
   "Alphacide"
  ],
  "linkRefs": [
   "Amate Yuzuriha (Machu)",
   "Machu"
  ],
  "keywords": [],
  "timings": [
   "Attack"
  ],
  "effectText": "Increase this Unit's AP by an amount equal to the number of cards in your hand.\n【Attack】If another friendly (Alphacide) Unit is in play and you have 5 or less cards in your hand, draw 1.",
  "imageUrl": "/api/gundam/image/GD06-003",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-003",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "LR"
 },
 "GD06-017": {
  "code": "GD06-017",
  "name": "GQuuuuuuX",
  "type": "unit",
  "color": "Blue",
  "level": 3,
  "cost": 2,
  "ap": 2,
  "hp": 4,
  "traits": [
   "Alphacide"
  ],
  "linkRefs": [
   "Amate Yuzuriha (Machu)",
   "Machu"
  ],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "While another friendly (Alphacide) Unit is in play, this Unit gains<Blocker>.\n\n(Rest this Unit to change the attack target to it.)",
  "imageUrl": "/api/gundam/image/GD06-017",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-017",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "C"
 },
 "GD06-081": {
  "code": "GD06-081",
  "name": "Amate Yuzuriha (Machu)",
  "type": "pilot",
  "color": "Blue",
  "level": 4,
  "cost": 1,
  "ap": null,
  "hp": null,
  "traits": [
   "Alphacide",
   "Newtype"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "repair",
    "value": 2
   }
  ],
  "timings": [
   "Burst"
  ],
  "effectText": "【Burst】Add this card to your hand.\nWhile this Unit is (Alphacide), it gains<Repair 2>.\n\n(At the end of your turn, this Unit recovers the specified number of HP.)",
  "imageUrl": "/api/gundam/image/GD06-081",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-081",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "R",
  "apBonus": 1,
  "hpBonus": 2
 },
 "GD03-109": {
  "code": "GD03-109",
  "name": "Improved Technique",
  "type": "command",
  "color": "Red",
  "level": 3,
  "cost": 3,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Activate this card's 【Main】.\n【Main】/【Action】Choose 1 enemy Unit that is Lv.4 or lower. Deal 3 damage to it. If there are 2 or more cards with \"Improved Technique\" in their card name in your trash, choose 1 enemy Unit instead.",
  "imageUrl": "/api/gundam/image/GD03-109",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD03-109",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "R"
 },
 "GD06-101": {
  "code": "GD06-101",
  "name": "The Gundam Says",
  "type": "command",
  "color": "Blue",
  "level": 6,
  "cost": 2,
  "ap": null,
  "hp": null,
  "traits": [
   "Alphacide"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Choose 1 enemy Unit with 5 or less HP. Return it to its owner's hand.\n【Main】/【Action】Choose 1 enemy Unit with 5 or less HP. Return it to its owner's hand. Then, if a friendly (Alphacide) Link Unit is in play, draw 1.",
  "imageUrl": "/api/gundam/image/GD06-101",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD06-101",
  "sourceTitle": "Mobile Suit Gundam GQuuuuuuX",
  "rarity": "R"
 },
 "ST03-013": {
  "code": "ST03-013",
  "name": "Close Combat",
  "type": "command",
  "color": "Red",
  "level": 2,
  "cost": 2,
  "ap": null,
  "hp": null,
  "traits": [],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Main",
   "Action"
  ],
  "effectText": "【Burst】Activate this card's 【Main】.\n【Main】/【Action】Choose 1 enemy Unit. Deal 2 damage to it.",
  "imageUrl": "/api/gundam/image/ST03-013",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=ST03-013",
  "sourceTitle": "Mobile Suit Gundam Unicorn",
  "rarity": "C"
 },
 "GD01-128": {
  "code": "GD01-128",
  "name": "Mining Asteroid Palau",
  "type": "base",
  "color": "Red",
  "level": 2,
  "cost": 1,
  "ap": null,
  "hp": 6,
  "traits": [
   "Neo Zeon",
   "Stronghold"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [
   "Burst",
   "Deploy"
  ],
  "effectText": "【Burst】Deploy this card.\n【Deploy】Add 1 of your Shields to your hand.",
  "imageUrl": "/api/gundam/image/GD01-128",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=GD01-128",
  "sourceTitle": "Mobile Suit Gundam Unicorn",
  "rarity": "C"
 },
 "T-011": {
  "code": "T-011",
  "name": "Fatum-00",
  "type": "unit_token",
  "color": null,
  "level": null,
  "cost": null,
  "ap": 2,
  "hp": 2,
  "traits": [
   "Triple Ship Alliance"
  ],
  "linkRefs": [],
  "keywords": [
   {
    "keyword": "blocker"
   }
  ],
  "timings": [],
  "effectText": "<Blocker> (Rest this Unit to change the attack target to it.)",
  "imageUrl": "/api/gundam/image/T-011",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=T-011",
  "sourceTitle": "Mobile Suit Gundam SEED",
  "rarity": "C"
 },
 "T-022": {
  "code": "T-022",
  "name": "Wire-Guided Arm",
  "type": "unit_token",
  "color": null,
  "level": null,
  "cost": null,
  "ap": 2,
  "hp": 1,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "This Unit can't be paired with a Pilot.",
  "imageUrl": "/api/gundam/image/T-022",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=T-022",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "C"
 },
 "T-023": {
  "code": "T-023",
  "name": "Zeong (Head)",
  "type": "unit_token",
  "color": null,
  "level": null,
  "cost": null,
  "ap": 3,
  "hp": 1,
  "traits": [
   "Zeon"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "-",
  "imageUrl": "/api/gundam/image/T-023",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=T-023",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "C"
 },
 "T-029": {
  "code": "T-029",
  "name": "Bit / Funnel",
  "type": "unit_token",
  "color": null,
  "level": null,
  "cost": null,
  "ap": 2,
  "hp": 2,
  "traits": [
   "Long-Range Weapon"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "This Unit can't be paired with a Pilot or attack.",
  "imageUrl": "/api/gundam/image/T-029",
  "detailUrl": "https://www.gundam-gcg.com/en/cards/detail.php?detailSearch=T-029",
  "sourceTitle": "Mobile Suit Gundam",
  "rarity": "C"
 },
 "TOKEN-TALLGEESE": {
  "code": "TOKEN-TALLGEESE",
  "name": "Tallgeese",
  "type": "unit_token",
  "color": null,
  "level": null,
  "cost": null,
  "ap": 4,
  "hp": 2,
  "traits": [
   "OZ"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "Unit token AP4/HP2 (OZ)."
 },
 "TOKEN-LEO": {
  "code": "TOKEN-LEO",
  "name": "Leo",
  "type": "unit_token",
  "color": null,
  "level": null,
  "cost": null,
  "ap": 1,
  "hp": 1,
  "traits": [
   "OZ"
  ],
  "linkRefs": [],
  "keywords": [],
  "timings": [],
  "effectText": "Unit token AP1/HP1 (OZ)."
 }
};

export const GUNDAM_TOKEN_DEFINITIONS: Record<string, GundamCardDefinition> = Object.fromEntries(
  Object.entries(RAW_DEFINITIONS).filter(([, def]) => def.type === 'unit_token'),
);

function withAbilities(definitions: Record<string, GundamCardDefinition>): Record<string, GundamCardDefinition> {
  const out: Record<string, GundamCardDefinition> = {};
  for (const [code, def] of Object.entries(definitions)) {
    out[code] = { ...def, abilities: GUNDAM_ABILITIES[code] ?? def.abilities };
  }
  return out;
}

function metaDeck(params: {
  id: string; name: string; archetype: string; description: string; source: string;
  entries: [string, number][];
}): GundamSavedDeck {
  const definitions: Record<string, GundamCardDefinition> = {};
  const colors = new Set<string>();
  for (const [code] of params.entries) {
    definitions[code] = RAW_DEFINITIONS[code];
    const color = RAW_DEFINITIONS[code].color;
    if (color) colors.add(color);
  }
  for (const [code, def] of Object.entries(GUNDAM_TOKEN_DEFINITIONS)) definitions[code] = def;
  return {
    id: params.id,
    name: params.name,
    archetype: params.archetype,
    description: params.description,
    isStarter: false,
    colors: [...colors].sort() as GundamSavedDeck['colors'],
    entries: params.entries.map(([code, quantity]) => ({ code, quantity })),
    definitions: withAbilities(definitions),
    source: params.source,
    updatedAt: 0,
  };
}

export const GUNDAM_META_DECKS: GundamSavedDeck[] = [
  metaDeck({
    id: "gundam-meta-mobile-fighter", name: "Mobile Fighter / G Fighters", archetype: "Mobile Fighter",
    description: "Meta GD06: motor de Commands (Special Move) com Master Gundam causando 5 de dano no Shield ao atacar. Lista vencedora 6-0 do Monday Showdown Assault GD06-1 (21/12/2026, HR_Z).",
    source: "https://gundeck.ai/events/2026-12-21-monday-showdown-assault-gd06-1-europe-and-asia",
    entries: [["GD05-069", 4], ["GD06-064", 4], ["GD05-066", 4], ["GD05-072", 4], ["GD04-068", 2], ["GD05-033", 4], ["GD06-033", 1], ["GD05-097", 4], ["GD05-089", 3], ["GD05-111", 4], ["GD01-118", 4], ["GD05-121", 4], ["GD05-110", 4], ["GD05-120", 2], ["GD05-128", 2]],
  }),
  metaDeck({
    id: "gundam-meta-strike-freedom-blockers", name: "Strike Freedom Blockers", archetype: "Strike Freedom Blockers",
    description: "Meta GD06: parede de Blockers até Strike Freedom + Kira. Lista vencedora 9-0 do Ohio Regional (06/12/2026, ABurningFalcon).",
    source: "https://www.pankurecords.com/char/events/gd06-fab5de89274b",
    entries: [["GD01-066", 4], ["GD04-068", 4], ["GD04-077", 4], ["GD05-002", 4], ["GD05-010", 3], ["GD06-002", 1], ["GD06-064", 3], ["GD06-077", 3], ["ST04-001", 3], ["GD05-081", 4], ["GD06-082", 4], ["ST04-010", 3], ["GD01-100", 2], ["GD01-118", 4], ["GD06-120", 1], ["GD02-129", 2], ["GD06-130", 1]],
  }),
  metaDeck({
    id: "gundam-meta-qubeley-sazabi", name: "Qubeley-Sazabi", archetype: "Qubeley-Sazabi",
    description: "Meta GD06: sacrifica as próprias Units por valor com Qubeley, Sazabi e Zeong. Lista vencedora 12-1 do Bandai BCFest Singapura (05/12/2026, Flarrow).",
    source: "https://www.pankurecords.com/char/events/gd06-1531f2a23214",
    entries: [["GD02-055", 4], ["GD03-056", 4], ["GD04-017", 3], ["GD05-049", 4], ["GD06-050", 1], ["GD06-053", 2], ["GD06-062", 4], ["ST03-006", 4], ["ST03-008", 4], ["ST13-001", 4], ["GD05-093", 4], ["ST03-011", 1], ["ST05-010", 3], ["ST13-011", 4], ["GD05-114", 1], ["GD05-129", 3]],
  }),
  metaDeck({
    id: "gundam-meta-nu-gundam", name: "Nu Gundam / Londo Bell", archetype: "Nu Gundam",
    description: "Meta GD06: aggro de Units baratas com Nu Gundam Breach 5. Lista 2º lugar do Ohio Regional (06/12/2026, Taidana).",
    source: "https://tcggather.com/gundam/meta/deck/01M9A2QECRVW216A1H7T8EGD7X",
    entries: [["GD05-017", 4], ["GD05-019", 4], ["GD05-027", 4], ["GD05-029", 4], ["GD01-030", 4], ["ST03-008", 4], ["GD06-025", 2], ["ST01-001", 4], ["GD01-008", 3], ["GD01-018", 1], ["GD05-085", 4], ["ST01-010", 4], ["GD05-086", 1], ["GD01-100", 2], ["GD05-105", 2], ["GD05-125", 1], ["ST02-016", 2]],
  }),
  metaDeck({
    id: "gundam-meta-alphacide", name: "Strike Freedom & Alphacide", archetype: "Alphacide",
    description: "Meta GD06 em ascensão: GQuuuuuuX + Strike Freedom com remoção vermelha. Lista vencedora 8-0 do Wakefield Regional (20/12/2026, JthT).",
    source: "https://www.pankurecords.com/char/events/gd06-4b1fb78d2fcd",
    entries: [["GD04-016", 4], ["GD05-002", 4], ["GD05-005", 4], ["GD06-003", 4], ["GD06-017", 4], ["GD06-033", 3], ["GD05-081", 4], ["GD06-081", 4], ["GD01-100", 1], ["GD03-109", 1], ["GD05-110", 4], ["GD05-111", 4], ["GD06-101", 1], ["ST03-013", 4], ["GD01-128", 4]],
  }),
];

export function getGundamMetaDeckById(id: string): GundamSavedDeck | undefined {
  return GUNDAM_META_DECKS.find((d) => d.id === id);
}

