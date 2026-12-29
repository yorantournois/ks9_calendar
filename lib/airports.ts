/** Airports by code: city, and the zone its clock is in. Typing a code fills in both. A code that is not here just works as text. */
const LIST = `Europe/Amsterdam AMS Amsterdam|RTM Rotterdam|EIN Eindhoven|GRQ Groningen|MST Maastricht
Europe/Brussels BRU Brussels|CRL Charleroi
Europe/Berlin BER Berlin|FRA Frankfurt|MUC Munich|DUS Düsseldorf|HAM Hamburg|CGN Cologne|STR Stuttgart|NRN Weeze
Europe/Paris CDG Paris|ORY Paris Orly|NCE Nice|LYS Lyon|MRS Marseille|TLS Toulouse|BOD Bordeaux
Europe/London LHR London Heathrow|LGW London Gatwick|STN London Stansted|LCY London City|LTN London Luton|MAN Manchester|EDI Edinburgh|GLA Glasgow|BRS Bristol
Europe/Dublin DUB Dublin
Europe/Madrid MAD Madrid|BCN Barcelona|AGP Málaga|VLC Valencia|SVQ Seville|ALC Alicante|PMI Palma|IBZ Ibiza|BIO Bilbao
Atlantic/Canary TFS Tenerife|LPA Gran Canaria|ACE Lanzarote|FUE Fuerteventura
Europe/Lisbon LIS Lisbon|OPO Porto|FAO Faro|FNC Madeira
Europe/Rome FCO Rome|MXP Milan|LIN Milan Linate|BGY Bergamo|VCE Venice|NAP Naples|CTA Catania|PSA Pisa|BLQ Bologna|PMO Palermo
Europe/Zurich ZRH Zurich|GVA Geneva|BSL Basel
Europe/Vienna VIE Vienna|INN Innsbruck|SZG Salzburg
Europe/Copenhagen CPH Copenhagen|BLL Billund
Europe/Stockholm ARN Stockholm|GOT Gothenburg
Europe/Oslo OSL Oslo|BGO Bergen|TOS Tromsø
Europe/Helsinki HEL Helsinki|RVN Rovaniemi
Atlantic/Reykjavik KEF Reykjavik
Europe/Prague PRG Prague
Europe/Warsaw WAW Warsaw|KRK Kraków
Europe/Budapest BUD Budapest
Europe/Athens ATH Athens|HER Heraklion|RHO Rhodes|SKG Thessaloniki|CFU Corfu|JTR Santorini
Europe/Zagreb ZAG Zagreb|SPU Split|DBV Dubrovnik
Europe/Istanbul IST Istanbul|SAW Istanbul Sabiha|AYT Antalya
Africa/Casablanca RAK Marrakesh|CMN Casablanca
Africa/Cairo CAI Cairo
Africa/Johannesburg JNB Johannesburg|CPT Cape Town
Africa/Nairobi NBO Nairobi
Asia/Dubai DXB Dubai|AUH Abu Dhabi
Asia/Qatar DOH Doha
Asia/Kolkata DEL Delhi|BOM Mumbai|BLR Bangalore
Asia/Bangkok BKK Bangkok|HKT Phuket|CNX Chiang Mai
Asia/Singapore SIN Singapore
Asia/Kuala_Lumpur KUL Kuala Lumpur
Asia/Jakarta CGK Jakarta
Asia/Makassar DPS Bali
Asia/Ho_Chi_Minh SGN Ho Chi Minh City|HAN Hanoi
Asia/Manila MNL Manila
Asia/Hong_Kong HKG Hong Kong
Asia/Taipei TPE Taipei
Asia/Shanghai PVG Shanghai|PEK Beijing|PKX Beijing Daxing|CAN Guangzhou|CTU Chengdu|SZX Shenzhen
Asia/Seoul ICN Seoul
Asia/Tokyo HND Tokyo Haneda|NRT Tokyo Narita|KIX Osaka
Australia/Sydney SYD Sydney|MEL Melbourne
Pacific/Auckland AKL Auckland
America/New_York JFK New York JFK|EWR Newark|LGA New York LaGuardia|BOS Boston|PHL Philadelphia|IAD Washington|MIA Miami|ATL Atlanta|MCO Orlando|DTW Detroit
America/Toronto YYZ Toronto|YUL Montreal
America/Chicago ORD Chicago|DFW Dallas|IAH Houston|AUS Austin|MSP Minneapolis|MSY New Orleans
America/Denver DEN Denver|SLC Salt Lake City
America/Los_Angeles LAX Los Angeles|SFO San Francisco|SEA Seattle|SAN San Diego|LAS Las Vegas|PDX Portland
America/Vancouver YVR Vancouver
Pacific/Honolulu HNL Honolulu
America/Mexico_City MEX Mexico City
America/Cancun CUN Cancún
America/Curacao CUR Curaçao
America/Aruba AUA Aruba
America/Paramaribo PBM Paramaribo
America/Costa_Rica SJO San José
America/Panama PTY Panama City
America/Bogota BOG Bogotá
America/Lima LIM Lima
America/Sao_Paulo GRU São Paulo|GIG Rio de Janeiro
America/Argentina/Buenos_Aires EZE Buenos Aires
America/Santiago SCL Santiago`
export const AIRPORTS: Record<string, { city: string; zone: string }> = Object.fromEntries(LIST.split('\n').flatMap(line => {
  const cut = line.indexOf(' '), zone = line.slice(0, cut)
  return line.slice(cut + 1).split('|').map(a => [a.slice(0, 3), { city: a.slice(4), zone }])
}))
