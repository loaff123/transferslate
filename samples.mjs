export const samples = {
  "club": [
    "ABCDE\n8 BE?\n8 DE?\n6 AEBDC\n16 BACD\n7 ECDAB\n20 DEA\n15 ADCBE\n16 CDEA\n10 CABD\n15 CDBAE\n15 DEAC\n",
    4
  ],
  "classroom": [
    "ABCD\n4 ABDC\n4 ACBD\n2 ADBC\n7 BCDA\n8 BDCA\n18 CDBA\n17 DCBA\n",
    0
  ],
  "late": [
    "CABD\n17 A\n10 BDA\n4 BD?\n2 D?\n8 DA\n10 CB?\n6 CA\n",
    2
  ],
  "tie": [
    "CBA\n10 ABC\n10 BCA\n10 CAB\n",
    0
  ],
  "nine": [
    "IHGFEDCBA\n161223 ABC?\n193440 BCDEF\n304554 CADFGH\n198625 D?\n83724 EB?\n89056 FBA\n135528 GF?\n182379 HCIB\n172120 IA\n98523 AEF\n42569 BHAGF\n51229 EGDB\n80191 DCABE?\n",
    30000
  ],
  "macnamara": [
    "ABCDEFGH\n1835 A?\n26976 B?\n29552 C?\n1946 E?\n1724 F?\n27587 G?\n2062 H?\n188 DA?\n142 DB?\n64 DC?\n302 DE?\n69 DF?\n54 DG?\n530 DH?\n",
    0
  ]
}

export const sources = {
  classroom:'https://education.aec.gov.au/getvoting/content/instructions-counting.html',
  macnamara:'https://results.aec.gov.au/27966/Website/HouseDivisionPage-27966-322.htm'
}
export const provenance = [
  'TransferSlate outputs are hypothetical completions, never official returns.',
  'Built-in classroom profile reconstructed from the AEC Get Voting example.',
  sources.classroom,
  'Built-in Macnamara 2022 retains first preferences and the first transfer only.',
  sources.macnamara,
  'Australian Electoral Commission. © Commonwealth of Australia 2017.',
  'AEC general terms https://www.aec.gov.au/footer/copyright.htm',
  'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
  'Counts recoded with anonymous option letters. No endorsement implied.'
]
