/**
 * What the app knows about to-dos by itself, in Dutch and English. A theme is only used when a category has a name that
 * fits it (names), or else a category of a theme it can fall back on (or).
 * Words: a star at an end means anything can follow or come before, an underscore stands for a space.
 * sure decides by itself: "retour stofzuiger" is a return, "stofzuiger kopen" an errand. strong and plain add up. weak
 * words, like "prep", only count together with something else.
 */
export type Theme = { names: string; or?: string[]; sure?: string; buy?: string; strong: string; plain: string; weak?: string }
export const THEMES: Record<string, Theme> = {
  returns: {
    names: 'return* retour* terugstur* refund* orders bestelling*', or: ['orders', 'errands'],
    sure: 'retour* return returns retourn* terugstur* terugbreng* refund* ruilen omruilen terug_sturen terug_brengen send_back bring_back take_back geld_terug',
    strong: 'dhl postnl ups dpd gls vinted', plain: 'zalando bol amazon coolblue zara asos wehkamp label pakket* parcel package doos',
  },
  orders: {
    names: 'order* bestel* pakket* parcel* package* online* delivery deliveries levering*', or: ['returns', 'errands'],
    sure: 'bestellen bestel nabestellen order reorder', strong: 'pakket* pakje* parcel* package* bezorg* levering* delivery postnl dhl dpd ups gls track_and_trace marktplaats vinted afhaalpunt pickup_point',
    plain: 'bol amazon coolblue zalando ikea wehkamp bestelling* webshop online',
  },
  groceries: {
    names: 'grocer* boodschap* supermarkt* supermarket* shopping', or: ['errands'],
    strong: 'boodschap* grocer* supermarkt* supermarket albert_heijn jumbo lidl aldi picnic plus_markt ah markt market',
    plain: 'melk milk brood bread eieren eggs kaas cheese groente* vegetable* fruit bananen appels wc_papier toiletpapier toilet_paper koffie coffee thee wijn wine bier beer vlees meat slager butcher bakker bakery',
  },
  errands: {
    names: 'errand* boodschap* klusjes winkel* shop* kopen halen buy todo_in_town', or: ['groceries'],
    buy: 'kopen koop buy aanschaffen inkopen', strong: 'halen ophalen afhalen haal pick_up collect wegbrengen afgeven inleveren drop_off langsgaan boodschap* winkel* shop shopping store action hema gamma praxis hornbach karwei kruidvat etos blokker decathlon mediamarkt intertuin tuincentrum',
    plain: 'ikea cadeau* gift present bloemen flowers kleermaker tailor stomerij schoenmaker apotheek pharmacy postkantoor post_office brievenbus sleutel* batterijen batteries bibliotheek library kringloop glasbak milieustraat stort', weak: 'nieuwe new brengen bring get',
  },
  cleaning: {
    names: 'clean* schoonma* poets* huishoud* household chores', or: ['home'],
    strong: 'schoonma* schoon_maken clean cleaning deep_clean stofzuig* vacuum* dweil* mop mopping poets* schrob* scrub* afstof* stoffen dusting ontkalk* descale afwas* vaatwasser* dishwasher dishes opruim* tidy declutter ramen_lappen ramen_wassen glazenwasser ontvet* ontstop* soppen sop vegen sweep* bed_verschonen bed_opmaken beddengoed',
    plain: 'badkamer bathroom keuken kitchen wc toilet douche shower ramen windows vloer* floor* oven koelkast fridge magnetron microwave stof dust kalk vlekken stain* tapijt carpet afzuigkap filter prullenbak* vuilnis trash garbage bins stofzuiger gootsteen sink tegels tiles matras mattress', weak: 'doen lappen leeg legen empty wash boven beneden',
  },
  laundry: {
    names: 'laundry was wasgoed kleding clothes', or: ['cleaning', 'home'],
    strong: 'laundry wasmachine wasje wasgoed de_was was_doen was_opvouwen was_ophangen was_draaien strijken ironing droger dryer opvouwen fold_clothes handwas', plain: 'wassen lakens sheets handdoeken towels overhemd* shirts',
  },
  cooking: {
    names: 'cook* koken kook* food eten meal* maaltijd* keuken kitchen recept* recipe* bak* bake baking dinner',
    strong: 'koken kook* cook cooking bakken bak bake baking meal_prep mealprep maaltijd* recept* recipe* marineren marinate marinade avondeten diner dinner lunch ontbijt breakfast brunch bbq barbecue gourmet* deeg dough ontdooien defrost invriezen fermenteren kneden snijden',
    plain: 'meal meals eten food soep soup *soep saus sauce *saus pasta lasagne lasagna risotto curry salade salad *salade taart cake *taart cookies koekjes brownie* pudding toffee dessert toetje* nagerecht brood bread zuurdesem sourdough pizza taco* burger* kip chicken vis fish zalm salmon gehakt vlees meat groente* vegetable* rijst rice aardappel* potato* stamppot stoofpot stew ovenschotel wraps noodles ramen_noodles tofu eieren eggs pannenkoek* pancake* wafels oliebollen hapjes snacks borrelhapjes broodjes sandwich* smoothie* bouillon broth dressing hummus pesto kaas cheese chocola* chocolate karamel caramel ingredient* oven menu weekmenu',
    weak: 'prep preppen prepare voorbereiden maken make',
  },
  garden: {
    names: 'garden* tuin* plant* balkon balcony outdoor', or: ['home'],
    strong: 'bladeren leaves tuin* garden* snoei* prune pruning gras* maaien mow lawn onkruid weeds weeding planten zaaien sow harken rake schoffel* heg hedge bemesten compost verpotten repot water_geven water_plants',
    plain: 'plant plants rozen roses bloembollen bulbs boom bomen tree trees struik* takken branches schutting fence schuur shed terras patio balkon balcony kas greenhouse moestuin gieter',
  },
  home: {
    names: 'home house huis* klus* diy repair* reparat* maintenance onderhoud verbouw* renovat* interior* interieur* household huishoud*',
    strong: 'in_elkaar repareren repareer repair fix maken_laten verven schilderen paint painting boren drill ophangen hang monteren assemble installeren install vervangen replace isolatie insulation *isolatie verbouw* renovat* loodgieter plumber elektricien electrician klusjesman handyman cv_ketel boiler lekkage leak kitten schuren behangen wallpaper klus* schroeven stucen',
    plain: 'lamp lampen light kast cabinet closet plank shelf shelves muur wall plafond ceiling deur door kraan tap gordijn* curtain* spiegel mirror schilderij* bank sofa couch bed tafel table stoel* chair* verwarming heating radiator thermostaat dak roof goot gutter kozijn* slot lock bel rookmelder smoke_alarm verf stopcontact socket meubel* furniture kamer room zolder attic kelder basement gang hallway trap stairs vloer* floor*',
  },
  finance: {
    names: 'financ* money geld admin* paper* bills rekening* belasting* tax* bank* insurance verzekering*',
    strong: 'betalen betaal pay factuur facturen invoice* rekening* bill bills belasting* tax taxes aangifte toeslag* verzeker* *verzekering insurance hypotheek mortgage declaratie declareren reimburse* boete fine abonnement* subscription* opzeggen cancel_subscription huur rent sparen savings bankrekening tikkie administratie budget* pensioen* pension',
    plain: 'geld money overmaken transfer contract* formulier* form forms digid gemeente paspoort passport rijbewijs licence license notaris notary ondertekenen sign document* papieren', weak: 'invullen fill_in regelen',
  },
  health: {
    names: 'health* gezond* medical medisch* zorg doctor* dokter* body',
    strong: 'dokter doctor huisarts gp tandarts dentist ziekenhuis hospital fysio* physio* psycholoog therap* medicijn* medicine* recept_ophalen vaccin* vaccination prik bloedprikken blood_test specialist opticien optician orthodont* dermatoloog mondhygienist* hygienist controle_afspraak gynaecoloog vitamine* vitamins',
    plain: 'apotheek pharmacy bril glasses lenzen lenses kapper haircut hairdresser massage zorgverzekering checkup',
  },
  sport: { names: 'sport* fitness workout* gym exercise training', or: ['health'], strong: 'sport* gym sportschool fitness workout hardlopen running yoga pilates zwemmen swimming padel tennis voetbal football squash crossfit wielrennen', plain: 'training schaatsen klimmen climbing rondje_rennen trainen wandelen walk' },
  car: {
    names: 'car cars auto* vehicle* vervoer transport fiets* bike*',
    strong: 'auto car apk garage banden tyres tires tanken refuel opladen_auto charge_the_car charge_car autowassen car_wash winterbanden parkeervergunning parkeer* wegenbelasting fiets* bike bicycle fietsenmaker lekke_band olie_verversen', plain: 'motor brandstof fuel ruitenwisser* laadpaal scooter', weak: 'opladen charge',
  },
  pets: {
    names: 'pet pets huisdier* dier* dog* hond* cat cats kat* animal*',
    strong: 'hond honden dog dogs puppy kat katten cat cats kitten huisdier* dierenarts vet hondenvoer kattenvoer kattenbak litter_box uitlaten hondenoppas dogsitter dog_sitter trimsalon vlooien ontwormen dierenwinkel konijn', plain: 'brokken kibble riem leash',
  },
  family: {
    names: 'famil* kids kinderen kind* baby school parent* ouders',
    strong: 'kinderen kids kind baby school schoolreis* oppas babysit* creche kinderopvang daycare luiers diapers zwemles ouderavond opa oma grandma grandpa', plain: 'mama papa mum mom dad zus broer sister brother ouders parents speelgoed toys huiswerk homework',
  },
  social: {
    names: 'social* friend* vriend* gift* cadeau* party feest* birthday* verjaardag* people contact*', or: ['family'],
    strong: 'verjaardag* birthday* feest* party uitnodig* invite invitation* cadeau* gift gifts present presents kaartje_sturen send_card felicit* bruiloft wedding borrel housewarming bellen_met call_mum', plain: 'vrienden friends familie family bezoek visit guests gasten kaart bloemen flowers bedanken thank whatsapp appen', weak: 'bellen call sturen send',
  },
  travel: {
    names: 'travel* trip* reis* reizen vakantie* holiday* vacation*',
    strong: 'vakantie* holiday* vacation reis* trip vlucht* flight* hotel* airbnb vliegtuig koffer* suitcase inpakken pack packing camping visum visa itinerary boarding* paklijst packing_list', plain: 'tickets ticket trein train eurostar ns paspoort passport reisverzekering huurauto rental_car museum', weak: 'boeken book reserveren reserve',
  },
  work: { names: 'work* werk* job baan career business office kantoor zaak', strong: 'werk* work baas boss collega* colleague* presentatie presentation deadline_werk vergadering meeting klant* client* sollicit* linkedin cv resume kantoor office rapport report', plain: 'email mail mailen slack planning project offerte', weak: 'afmaken finish' },
  study: { names: 'stud* learn* leren cursus course* opleiding education school boeken reading', strong: 'studeren study studie cursus course examen exam tentamen leren learn les lesson taalles duolingo scriptie thesis college', plain: 'boek book lezen read samenvatting summary oefenen practice' },
  tech: {
    names: 'tech* computer* digital* digitaal it ict internet online app apps',  or: ['home'],
    strong: 'computer laptop telefoon phone ipad iphone wifi router internet backup software update updaten wachtwoord* password* printer app website provider simkaart domein server', plain: 'printen print scannen scan foto* photos kabel cable oplader charger tv televisie sonos account', weak: 'instellen set_up',
  },
}
