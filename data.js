// StammbaumApp – Initiale Beispieldaten
const INITIAL_DATA = {
  meta: {
    treeName: "Familie Weber / Hoffmann",
    version: "2.1",
    updatedAt: "24.12.2026"
  },
  persons: [
    {
      id: "p1",
      givenName: "Johann Friedrich",
      callingName: "Johann",
      birthSurname: "Weber",
      marriedSurnames: [],
      nicknames: "Der alte Schmied",
      nameVariants: "Weber, Wäber, Textor",
      gender: "männlich",
      living: false,
      disappeared: false,
      residence: "Ansbach",
      bio: "Dorfschmied in Ansbach. Laut Familienüberlieferung half er 1898 beim Bau der neuen Scheune im Nachbarort.",
      occupations: "Hufschmied, Landwirt",
      titles: "Meister",
      religion: "evangelisch-lutherisch",
      quotes: "„Ein gutes Eisen bricht nicht bei Frost.“",
      notes: "Geburtsjahr in der Sterbeurkunde leicht abweichend (1866 vs. 1867).",
      sensitive: { contact: "", medical: "Herzerkrankung im Alter", estate: "" },
      confidence: "sicher",
      events: [
        {
          id: "e1", type: "Geburt", dateQualifier: "exact", dateStart: "12.04.1867", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Onolzbach (Ansbach), Mittelfranken",
          placeModern: "Ansbach, Bayern, Deutschland", witnesses: "Hebamme Maria Braun", sourceId: "s1", confidence: "sicher", note: ""
        },
        {
          id: "e2", type: "Heirat", dateQualifier: "exact", dateStart: "03.06.1894", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Ansbach, St. Gumbertus",
          placeModern: "Ansbach, Bayern, Deutschland", witnesses: "Trauzeugen: Karl Weber, Peter Klein", sourceId: "s2", confidence: "sicher", note: ""
        },
        {
          id: "e3", type: "Tod", dateQualifier: "exact", dateStart: "19.11.1941", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Ansbach",
          placeModern: "Ansbach, Bayern, Deutschland", witnesses: "", sourceId: "s3", confidence: "sicher", note: ""
        }
      ]
    },
    {
      id: "p2",
      givenName: "Anna Maria",
      callingName: "Maria",
      birthSurname: "Hoffmann",
      marriedSurnames: ["Weber"],
      nicknames: "",
      nameVariants: "Hofmann, Hoffmann",
      gender: "weiblich",
      living: false,
      disappeared: false,
      residence: "Ansbach",
      bio: "Wuchs in Rothenburg auf und führte später den Haushalt sowie den kleinen Hofladen in Ansbach.",
      occupations: "Bäuerin, Händlerin",
      titles: "",
      religion: "evangelisch-lutherisch",
      quotes: "",
      notes: "Geburtsdatum noch nicht exakt belegt – laut Zensus ca. 1871.",
      sensitive: { contact: "", medical: "", estate: "" },
      confidence: "wahrscheinlich",
      events: [
        {
          id: "e4", type: "Geburt", dateQualifier: "approx", dateStart: "1871", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Rothenburg ob der Tauber",
          placeModern: "Rothenburg ob der Tauber, Bayern, Deutschland", witnesses: "", sourceId: "s4", confidence: "wahrscheinlich", note: "Mündliche Überlieferung"
        },
        {
          id: "e5", type: "Tod", dateQualifier: "between", dateStart: "1948", dateEnd: "1950",
          calendar: "gregorianisch", placeHistoric: "Ansbach",
          placeModern: "Ansbach, Bayern, Deutschland", witnesses: "", sourceId: "", confidence: "hypothese", note: "Im Kirchenbuch bisher nicht gefunden"
        }
      ]
    },
    {
      id: "p3",
      givenName: "Karl Heinrich",
      callingName: "Karl",
      birthSurname: "Weber",
      marriedSurnames: [],
      nicknames: "",
      nameVariants: "",
      gender: "männlich",
      living: false,
      disappeared: false,
      residence: "Nürnberg",
      bio: "Erster Sohn von Johann und Maria. Wanderte 1922 kurzzeitig nach Breslau aus und kehrte 1930 nach Franken zurück.",
      occupations: "Eisenbahner, Maschinist",
      titles: "",
      religion: "evangelisch-lutherisch",
      quotes: "",
      notes: "",
      sensitive: { contact: "", medical: "", estate: "" },
      confidence: "sicher",
      events: [
        {
          id: "e6", type: "Geburt", dateQualifier: "exact", dateStart: "14.02.1896", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Ansbach",
          placeModern: "Ansbach, Bayern, Deutschland", witnesses: "Pate: Heinrich Hoffmann", sourceId: "s1", confidence: "sicher", note: ""
        },
        {
          id: "e8", type: "Tod", dateQualifier: "exact", dateStart: "09.08.1974", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Nürnberg",
          placeModern: "Nürnberg, Bayern, Deutschland", witnesses: "", sourceId: "s3", confidence: "sicher", note: ""
        }
      ]
    },
    {
      id: "p4",
      givenName: "Elisabeth",
      callingName: "Liesl",
      birthSurname: "Bauer",
      marriedSurnames: ["Weber"],
      nicknames: "Oma Liesl",
      nameVariants: "",
      gender: "weiblich",
      living: false,
      disappeared: false,
      residence: "Nürnberg",
      bio: "Schneiderin aus Nürnberg. Liebte Briefe und führte jahrzehntelang Tagebuch.",
      occupations: "Schneiderin",
      titles: "",
      religion: "katholisch",
      quotes: "„Gut genäht hält ein Leben lang.“",
      notes: "",
      sensitive: { contact: "", medical: "", estate: "" },
      confidence: "sicher",
      events: [
        {
          id: "e9", type: "Geburt", dateQualifier: "exact", dateStart: "28.09.1901", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Nürnberg",
          placeModern: "Nürnberg, Bayern, Deutschland", witnesses: "", sourceId: "", confidence: "sicher", note: ""
        },
        {
          id: "e10", type: "Tod", dateQualifier: "exact", dateStart: "11.03.1986", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Nürnberg",
          placeModern: "Nürnberg, Bayern, Deutschland", witnesses: "", sourceId: "", confidence: "sicher", note: ""
        }
      ]
    },
    {
      id: "p5",
      givenName: "Thomas",
      callingName: "Thomas",
      birthSurname: "Weber",
      marriedSurnames: [],
      nicknames: "",
      nameVariants: "",
      gender: "männlich",
      living: true,
      disappeared: false,
      residence: "Nürnberg",
      bio: "Familienchronist und Bewahrer der alten Fotokiste.",
      occupations: "Ingenieur",
      titles: "Dipl.-Ing.",
      religion: "konfessionslos",
      quotes: "",
      notes: "",
      sensitive: {
        contact: "Musterstraße 12, 90402 Nürnberg (privat)",
        medical: "Blutgruppe A+",
        estate: "Familienalbum bei Thomas im Kellerarchiv"
      },
      confidence: "sicher",
      events: [
        {
          id: "e11", type: "Geburt", dateQualifier: "exact", dateStart: "04.07.1964", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Nürnberg",
          placeModern: "Nürnberg, Bayern, Deutschland", witnesses: "", sourceId: "", confidence: "sicher", note: ""
        }
      ]
    },
    {
      id: "p6",
      givenName: "Sabine",
      callingName: "Sabine",
      birthSurname: "Keller",
      marriedSurnames: ["Weber"],
      nicknames: "",
      nameVariants: "",
      gender: "weiblich",
      living: true,
      disappeared: false,
      residence: "Nürnberg",
      bio: "Patchwork-Mutter und begeisterte Fotografin.",
      occupations: "Lehrerin",
      titles: "",
      religion: "evangelisch",
      quotes: "",
      notes: "",
      sensitive: { contact: "sabine.example@local (privat)", medical: "", estate: "" },
      confidence: "sicher",
      events: [
        {
          id: "e12", type: "Geburt", dateQualifier: "exact", dateStart: "22.11.1968", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Fürth",
          placeModern: "Fürth, Bayern, Deutschland", witnesses: "", sourceId: "", confidence: "sicher", note: ""
        }
      ]
    },
    {
      id: "p7",
      givenName: "Lukas",
      callingName: "Lukas",
      birthSurname: "Weber",
      marriedSurnames: [],
      nicknames: "",
      nameVariants: "",
      gender: "männlich",
      living: true,
      disappeared: false,
      residence: "München",
      bio: "Sohn von Thomas und Sabine. Entwickelt diese Familien-App.",
      occupations: "Softwareentwickler",
      titles: "",
      religion: "konfessionslos",
      quotes: "",
      notes: "",
      sensitive: { contact: "", medical: "", estate: "" },
      confidence: "sicher",
      events: [
        {
          id: "e13", type: "Geburt", dateQualifier: "exact", dateStart: "15.05.1996", dateEnd: "",
          calendar: "gregorianisch", placeHistoric: "Nürnberg",
          placeModern: "Nürnberg, Bayern, Deutschland", witnesses: "", sourceId: "", confidence: "sicher", note: ""
        }
      ]
    }
  ],
  relationships: [
    { id: "r1", from: "p1", to: "p2", type: "Ehe/Partnerschaft", startDate: "03.06.1894", endDate: "19.11.1941", status: "beendet durch Tod", sourceId: "s2", confidence: "sicher" },
    { id: "r2", from: "p1", to: "p3", type: "leibliches Elternteil", startDate: "14.02.1896", endDate: "", status: "aktiv", sourceId: "s1", confidence: "sicher" },
    { id: "r3", from: "p2", to: "p3", type: "leibliches Elternteil", startDate: "14.02.1896", endDate: "", status: "aktiv", sourceId: "s1", confidence: "sicher" },
    { id: "r4", from: "p3", to: "p4", type: "Ehe/Partnerschaft", startDate: "10.09.1921", endDate: "09.08.1974", status: "beendet durch Tod", sourceId: "", confidence: "sicher" },
    { id: "r5", from: "p3", to: "p5", type: "leibliches Elternteil", startDate: "04.07.1964", endDate: "", status: "aktiv", sourceId: "", confidence: "sicher" },
    { id: "r6", from: "p4", to: "p5", type: "adoptiert", startDate: "04.07.1964", endDate: "", status: "aktiv", sourceId: "", confidence: "sicher" },
    { id: "r7", from: "p5", to: "p6", type: "Ehe/Partnerschaft", startDate: "20.08.1994", endDate: "", status: "aktiv", sourceId: "", confidence: "sicher" },
    { id: "r8", from: "p5", to: "p7", type: "leibliches Elternteil", startDate: "15.05.1996", endDate: "", status: "aktiv", sourceId: "", confidence: "sicher" },
    { id: "r9", from: "p6", to: "p7", type: "leibliches Elternteil", startDate: "15.05.1996", endDate: "", status: "aktiv", sourceId: "", confidence: "sicher" }
  ],
  sources: [
    { id: "s1", title: "Kirchenbuch St. Gumbertus Ansbach (Taufen 1860–1900)", type: "Kirchenbuch", archive: "Landeskirchliches Archiv", date: "1867 / 1896", confidence: "sicher", citation: "Signatur KB-ANS-1867-042", note: "Gut lesbare Kurrentschrift.", fileData: "", fileName: "", fileType: "" },
    { id: "s2", title: "Heiratsurkunde Weber / Hoffmann 1894", type: "Urkunde", archive: "Standesamt Ansbach", date: "03.06.1894", confidence: "sicher", citation: "Nr. 38/1894", note: "Mit zwei Trauzeugen verzeichnet.", fileData: "", fileName: "", fileType: "" },
    { id: "s3", title: "Sterbeurkunden Sammlung Familie Weber", type: "Urkunde", archive: "Familienarchiv", date: "1941–1974", confidence: "sicher", citation: "Ordner Blau, Fach 2", note: "", fileData: "", fileName: "", fileType: "" },
    { id: "s4", title: "Erzählung von Onkel Karl (Notizen 1972)", type: "Mündliche Überlieferung", archive: "Privat", date: "1972", confidence: "wahrscheinlich", citation: "Tagebuch S. 14", note: "Enthält Hinweise auf Breslau.", fileData: "", fileName: "", fileType: "" }
  ],
  proposals: [
    {
      id: "prop1",
      author: "Familienmitglied (Gast)",
      date: "20.12.2026",
      targetPersonId: "p2",
      field: "Todesjahr",
      description: "Im alten Gebetbuch steht handschriftlich 1949 als Sterbejahr von Anna Maria.",
      status: "offen"
    }
  ],
  todos: [
    { id: "t1", line: "Linie Hoffmann", text: "Exaktes Geburtsdatum von Anna Maria Hoffmann (1871) in Rothenburg prüfen", done: false },
    { id: "t2", line: "Linie Weber", text: "Meldebescheinigung von Karl Weber aus Breslau (1922–1930) anfragen", done: false }
  ],
  historicalEvents: [
    { year: 1871, label: "Reichsgründung" },
    { year: 1914, label: "1. Weltkrieg" },
    { year: 1939, label: "2. Weltkrieg" },
    { year: 1949, label: "Gründung BRD" },
    { year: 1989, label: "Mauerfall" }
  ]
};
