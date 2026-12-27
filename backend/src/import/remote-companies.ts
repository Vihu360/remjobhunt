import type { Ats, Board } from "./companies.ts";

/**
 * Companies that posted remote jobs paying $100K or more in December 2026, from the public sheet "Remote $100K+"
 * by Tsenta, that the site didn't have. Each board was named by a job's own application link and answered on 2026-12-27.
 * Many are named here because their board gives another name, or none.
 */
type Boards = Partial<Record<Ats, Record<string, string>>>;

/** Large employers, and all those on systems that need a request a job: only their remote and hybrid jobs are read. */
const REMOTE_ONLY: Boards = {
  hibob: {
    IREN: "iren",
  },
  oracle: {
    "Abt Global": "egpy.fa.us2/CX_1", "ANI Pharmaceuticals, Inc.": "iboijb.fa.ocs/CX_1003", "APL Logistics": "hcut.fa.ap2/Careers",
    Argano: "fa-eyau-saasfaprod1.fa.ocs/Argano-Careers", "Boston Beer Company": "hcrb.fa.us2/BostonBeerCareers", "Cedars-Sinai": "hdkk.fa.us6/CX_1",
    "Cetera Financial Group": "ebhu.fa.us2/Careers", "Cherokee Federal": "ibtcjb.fa.ocs/CX_2", Claritev: "icgbqy.fa.ocs/CX_1",
    CooperCompanies: "hcjy.fa.us2/CX_1", "Cottage Health": "eglz.fa.us2/CX", Hilton: "efet.fa.us2/CX_1009", IHG: "fa-evax-saasfaprod1.fa.ocs/CX_1001",
    Legrand: "iadugs.fa.ocs/CX_1001", "Lifepoint Health": "ibnjjb.fa.ocs/CX", "Liquidity Services": "ebwi.fa.us2/careers-liquidityservices",
    Mapei: "fa-elhu-saasfaprod1.fa.ocs/CX_1", Mortenson: "fa-esgu-saasfaprod1.fa.ocs/CX", "Myriad Genetics": "ekgn.fa.us6/CX",
    NMDP: "hddl.fa.us2/CX_2", Pearson: "hccz.fa.em3/CX_1", PEMCO: "ejkz.fa.us2/CX_1", "ADI Global Distribution": "ehtl.fa.us6/CX_1", Resideo: "ehtl.fa.us6/CX",
    "S&C Electric Company": "ejia.fa.us6/CX_1001", "Springfield Clinic": "eify.fa.us6/CX_1004", Terracon: "ibspjb.fa.ocs/CX_3002",
    "The Forum at Rancho San Antonio": "eexs.fa.us2/ForumatRancho", "Tremco CPG Inc.": "hcwx.fa.us2/CX", Verisk: "fa-ewmy-saasfaprod1.fa.ocs/CX_1",
    Vertiv: "egup.fa.us2/CX_1", Wesco: "eklm.fa.us2/CX", WM: "emcm.fa.us2/CX_4001", Wood: "ehif.fa.em2/CX", WSP: "emit.fa.ca3/CX",
  },
  smartrecruiters: {
    Achieve: "achieve1", AECOM: "aecom2", "Anton Paar": "antonpaar1", "Bertelsmann-Jobs": "bertelsmann-jobs", "BEUMER Group": "beumergroup1",
    Blend360: "blend360", Care: "carecom1", "Check Point Software Technologies": "checkpointsoftwaretechnologies2",
    "Cornerstone Building Brands": "cornerstonebuildingbrandscareers", "EAC Product Development Solutions": "eacproductdevelopmentsolutions",
    "Fortune Brands": "fortunebrands", INFICON: "inficon2", Intuitive: "intuitive", "J.S. Held": "jsheldllc", "Logic20/20 Inc.": "logic2020inc",
    NBCUniversal: "nbcuniversal3", Nexthink: "nexthink", Ramboll: "ramboll3", "SOCIETE BIC": "societebic", "stow Group": "stowgroup",
    "Timmons Group": "timmonsgroup1", Trupanion: "trupanion1", "Turner & Townsend": "turnertownsend", Turnitin: "turnitinllc",
    "Umdasch Group": "umdaschgroup", Veilant: "veilant", Veolia: "veolia", Vericast: "vericast", Wabtec: "wabtec",
  },
  workday: {
    "7-Eleven": "my7elevenhr.wd12/careers", "8x8": "8x8inc.wd5/8x8_external_careers", ABB: "abb.wd3/external_career_page",
    "Academy of Art University": "academyofartuniversity.wd5/academy_of_art", Agilent: "agilent.wd5/agilent_careers",
    "Air Liquide": "airliquidehr.wd3/airgasexternalcareer", Alation: "alation.wd503/externalsite",
    "Alignment Health": "alignmenthealthcare.wd12/ahc_external", Alkami: "alkami.wd12/alkami", Amentum: "pae.wd1/amentum_careers",
    Ameresco: "ameresco.wd5/ameresco", Ancestry: "ancestry.wd501/careers", "Applied Information Sciences": "appliedis.wd5/ais_careers",
    "Ardent Mills": "ardentmills.wd5/ardent_mills_llc", argenx: "argenx.wd3/external_careers", Arxada: "lsi.wd3/arxada_careers",
    "Automated Media": "dealertire.wd5/ami", "Axis Communications": "axis.wd3/external_career_site", "Axos Bank": "axos.wd5/axos",
    Bayer: "bayer.wd103/bayer_external_career_site", BigCommerce: "bigcommerce.wd12/commerce", "Boston Financial": "orix.wd5/bfim",
    "Breakthrough T1D": "breakthrought1d.wd115/breakthrought1d", "BRG Consulting": "thinkbrg.wd5/brg_external_career_site",
    "Brown University Health": "brownhealth.wd12/external_careers", "C.H. Robinson": "chrobinson.wd5/chrobinson", Calix: "calix.wd1/external",
    "Capital One": "capitalone.wd12/capital_one", "Cardinal Health": "cardinalhealth.wd1/ext", "CareMore Health": "verawholehealth.wd1/caremore",
    "Carilion Clinic": "carilionclinic.wd12/external_careers", "Caris Life Sciences": "carislifesciences.wd12/cls", Cencora: "myhrabc.wd5/global",
    "Cerity Partners": "ceritypartners.wd12/ceritypartnerscareers", "Cherry Bekaert": "cbh.wd12/cherrybekaert",
    "Children's Hospital of Philadelphia": "chop.wd108/chopexternalcareers", "Clarus Technology": "independencepetgroup.wd12/clarus",
    "College Board": "collegeboard.wd1/careers", Colliers: "colliers.wd3/colliers-external-career-site",
    Consertus: "consertus.wd501/consertuscareers", Convergint: "convergint.wd501/gbl",
    "Corebridge Financial": "corebridgefinancial.wd1/corebridgefinancial", CrowdStrike: "crowdstrike.wd5/crowdstrikecareers",
    "CVS Health": "cvshealth.wd1/cvs_health_careers", "Data Innovations": "datainnovations.wd504/dicareers",
    DwyerOmega: "dwyeromega.wd503/dwyeromega", Dynata: "dynata.wd108/careers", "Eli Lilly and Company": "lilly.wd115/lly",
    Empower: "empower.wd12/empower", Entegris: "entegris.wd1/entegriscareers", Epiqsystems: "epiqsystems.wd503/epiq_careers",
    EverCommerce: "evercommerce.wd1/evercommerce_careers", Everise: "weareeverise.wd1/everisecareers", FINRA: "finra.wd1/finra",
    Fiserv: "fiserv.wd5/ext", "Freudenberg Group": "freudenberg.wd3/freudenberg-group",
    "FTI Consulting": "fticonsulting.wd108/fticonsultingcareersprivate", "GE Aerospace": "geaerospace.wd5/ge_externalsite",
    Genpact: "genpact.wd108/external_careers", "Georg Fischer Ltd.": "georgfischer.wd103/georgfischer_careers",
    "GIW Industries, Inc. (A KSB Company)": "ksb.wd3/ksb_externalcareersite", "GoHealth Urgent Care": "gohealthuc.wd12/external",
    "Guardant Health": "gh.wd1/gh", Guidehouse: "guidehouse.wd1/external", "Harris Computer": "harriscomputer.wd3/1",
    "Hartford Financial Services": "thehartford.wd5/careers_external", "HEI Hotels & Resorts": "heihotels.wd12/external_career_site",
    "Huron Consulting Group": "huron.wd1/huroncareers", Illumina: "illumina.wd1/illumina-careers",
    "Impact Advisors": "impactadvisors.wd501/impactadvisors", "Independence Pet Group": "independencepetgroup.wd12/careers",
    Insperity: "insperity.wd12/nsp", "iRhythm Technologies": "irhythmtech.wd5/irhythm", "JD Power": "jdpa.wd501/jdpower", JLL: "jll.wd1/jllcareers",
    "Jonas Software": "talentmanagementsolution.wd3/jonassoftwarecanada", "Jonas Software USA": "talentmanagementsolution.wd3/jonassoftwareusa",
    Keenova: "mallinckrodt.wd5/keenovacareers", LucyRx: "lucyrx.wd503/lucyrx", Marathonhealth: "marathonhealth.wd501/marathon-health-careers",
    "Marmon Foodservice Technologies": "marmon.wd501/marmon_careers", McKesson: "mckesson.wd3/external_careers",
    "Menarini Group": "menarini.wd103/menarini_global_careers", Merative: "merative.wd12/external_career_site",
    "MissionSquare Retirement": "icmarc.wd108/missionsquare", "Mitsubishi Chemical America": "mitsubishichemicalgroup.wd3/mccgroupcareers",
    Mizkan: "mizkan.wd504/mizkanglobalcareers", "Motorola Solutions": "motorolasolutions.wd5/careers", "MS Transverse": "msigna.wd5/mstc",
    "Mutual of Omaha": "mutualofomaha.wd108/external", "myPlace Health": "scanhealthplan.wd108/mphcareers",
    "New Charter Technologies": "newchartertech.wd12/elementtechnologies", Novonesis: "novonesis.wd103/novonesis_careers",
    "NTT DATA": "nttglobaldatacenters.wd501/external", Omnissa: "omnissa.wd501/omnissa_external_career_site",
    OneDigital: "onedigital.wd504/onedigital", OPENLANE: "openlane.wd115/openlane_careers", "Opensity Solutions": "opensity.wd503/opensity",
    Optiv: "optiv.wd5/optiv_careers", "ORIX Corporation USA": "orix.wd5/external_orix", Otis: "otis.wd504/rec_ext_gateway",
    "Pacific Life": "pacificlife.wd1/pacificlifecareers", "Perseus Group": "talentmanagementsolution.wd3/perseus-careers1",
    "Pets Best Insurance Services LLC": "independencepetgroup.wd12/petsbest", PIMCO: "pimco.wd1/pimco-careers",
    "PROCEPT BioRobotics": "proceptbiorobotics.wd108/procept", ProMach: "promachbuilt.wd108/promach", "Quirch Foods": "quirchfoods.wd12/quirch_foods",
    RELX: "relx.wd3/relx", "Repligen Corporation": "repligen.wd108/repligen_careers", "Republic Services": "republic.wd5/republic",
    "Resource Innovations": "resourceinnovations.wd504/ri", Revvity: "revvity.wd103/external", Rockpa: "rockpa.wd5/rpa-careers",
    Rsli: "rsli.wd503/rslijobs", Sanofi: "sanofi.wd3/sanoficareers", SEARHC: "searhc.wd5/searhc", Sedgwick: "sedgwick.wd1/sedgwick",
    SEH: "sehinc.wd12/seh", "Selective Insurance": "selective.wd504/selective_insurance_careers", SHI: "shi.wd12/shicareers",
    "Siemens Healthineers": "onehealthineers.wd3/shsjb", "Silgan Dispensing": "silgandispensing.wd501/silgan",
    "Skyward Specialty": "skywardinsurance.wd12/sky", "SOLV Energy": "solvenergy.wd1/solv_external_career",
    "SouthState Bank": "southstatebank.wd5/external", Spectris: "spectris.wd3/malvern_panalytical_careers",
    Strategus: "strategus.wd503/strateguscareers", Syssero: "syssero.wd501/syssero_external", Takeda: "takeda.wd502/external",
    "Tandem Diabetes Care": "tandemdiabetes.wd12/tandemdiabetes", Tarkett: "tarkett.wd3/tarkett_careers", "Tarkett Sports": "tarkett.wd3/tsp_careers",
    Tegria: "tegria.wd12/ext", "Teladoc Health": "teladoc.wd503/teladochealth_is_hiring", "Thales Group": "thales.wd3/equest",
    "The Jackson Laboratory": "thejacksonlaboratory.wd503/external_jax", "The TJX Companies": "tjx.wd1/tjx_external",
    "Thermo Fisher Scientific": "thermofisher.wd5/thermofishercareers", "thyssenkrupp Materials NA": "thyssenkruppmaterialsna.wd12/1",
    "Torch Technologies": "starfish.wd501/careers", "TP-Link": "tplink.wd503/external", Transamerica: "transamerica.wd5/us",
    Trimble: "trimble.wd1/trimblecareers", TSC: "tsc.wd12/tsc-careers", "University Corporation for Atmospheric Research": "ucar.wd5/ucar_careers",
    "University of Wisconsin–Madison": "wisconsin.wd1/uw_madison", Vantor: "maxar.wd1/vantor", Vizient: "vizient.wd1/vizient_careers",
    Walmart: "walmart.wd504/walmartexternal", "Watts Water": "wattswater.wd5/external", WEX: "wexinc.wd5/wexinc", "Wolters Kluwer": "wk.wd3/external",
    Workday: "workday.wd5/workday", Workiva: "workiva.wd503/careers", "Xeris Pharmaceuticals, Inc.": "xerispharma.wd503/xerispharmaceuticalscareers",
    "Zealand Pharma": "zealandpharma.wd3/external", ZEISS: "zeissgroup.wd3/external", Zelis: "zelis.wd115/zeliscareers", Zoetis: "zoetis.wd5/zoetis",
    ZOLL: "zoll.wd5/zollmedicalcorp",
  },
};

/** Smaller ones, read whole like any other board. */
const WHOLE: Boards = {
  ashby: {
    "8090 Solutions": "8090 solutions inc", "Ad Hoc": "ad-hoc", Affiniti: "affiniti", DoorLoop: "doorloop", "HITSS USA": "hitss.us",
    IFS: "ifsnexusblack", Lemonade: "lemonade", "Liberate AI": "liberateai", "Overclock Labs": "ovrclk",
    Playlist: "ff9aed0a-282f-436c-9e4b-9dfb235f822c", Posh: "posh-ai", "Scout AI": "scout-ai", SugarAI: "sugarai", Thoughtworks: "thoughtworks",
    VibeIQ: "vibeiq", Vitalize: "vitalize",
  },
  bamboohr: {
    "Alliance for Learning Innovation": "afli", Altruix: "altruix", "American Camp Association": "acacamps",
    "ASE (National Institute for Automotive Service Excellence)": "ase", "Energy Project Partners, LLC": "energyprojectpartners",
    FILE: "filefoundation", ISOutsource: "isoutsource", "MAJUS consulting": "majusconsulting",
  },
  breezy: {
    Certivo: "certivo", "Cumula 3 Group": "cumula3", "German American": "german-american-chambers-of-commerce", "Happy Howl": "happy-howl",
    "Keelson Strategic": "keelson-strategic", "Network Coverage": "netcov", "Payroll Integrations Inc": "payroll-integrations",
    ShipScience: "shipscience", Worktank: "worktank",
  },
  greenhouse: {
    Accertify: "accertifyinc", BetterHelp: "betterhelpcom", "FORTÉ": "forte-us", HIKE2: "hike2", Known: "known", Later: "later",
    "Lincoln Avenue Communities": "lincolnavenue", PatientPoint: "patientpoint", "Sapia Works": "sapiaworks", Surmodics: "surmodics",
    TerrAscend: "terrascend", "Track Hospitality": "trackhospitality", UserGems: "usergems", "Vocate Education Solutions": "vocateeducationsolutions",
  },
  hibob: {
    CompassMSP: "compassmsp", "Gresham House": "gresham", HiBob: "hibob-e360", "Hyve Group": "hyvegroup", MPLC: "mplc", "Nexus Mods": "nexusmods",
    Semarchy: "semarchy", Talogy: "talogy", Xanadu: "xanadu",
  },
  jazzhr: {
    "Achievement Network": "theachievementnetwork", "Ascend Technologies": "teamascend", BetterRX: "betterrx", BRIDGE: "thebridgecorp",
    "Broetje Automation-USA": "broetjeautomation", "Carrington Talent Group": "carringtontalentgroup", "Catalyst Education": "catalysteducation",
    "Celerity Consulting Group": "celerityconsultinggroupinc", "Chadwick Martin Bailey": "cmbinfo", Cyclotron: "cyclotroninc",
    "Digital Harbor Foundation": "digitalharborfoundation", "Eagle Creek Renewable Energy LLC": "eaglecreekre",
    "Educators for Excellence": "educators4excellence", "Federal Guardian": "federalguardian", "Forward Majority": "forwardmajority",
    "Gallagher & Associates": "gallagherassociatesllc", "Grace Hill": "gracehill", GreenSlate: "gslate",
    "Grow Toward Your Vision": "growtowardyourvision", Harth: "harth", "I Halper Paper & Supplies Inc.": "ihalperpapersuppliesinc",
    "JoHo Talent Network": "johotalentnetwork", "Karman+": "karman", "Kingstone Insurance": "kingstoneinsurance", "Local Progress": "localprogress",
    Marketbridge: "marketbridge", Modea: "modea", MojoTech: "mojotech", "Nationwide IT Services": "nationwideitservices", NowSecure: "nowsecure",
    "Orion Digital": "mogo", "Panorama Global": "panoramaglobal", PayJunction: "payjunction", PharmaEssentia: "pharmaessentiausa",
    "Prima Chefs Inc": "primachefsinc", "Procare HR": "procarehra8", Prognos: "prognos", Prometheum: "prometheum",
    "Prometheus Federal Services": "prometheusfederalservices", "ReSource Pro": "resourcepro", Salted: "saltedinc", "SC&A": "scainc",
    "Scale Media": "scalemedia", "Sharing Excess": "sharingexcess", STARLIMS: "starlims", "Tardus Wealth Strategies": "tardus", Tivly: "tivly",
    "Upwardly Global": "upwardlyglobal", "Virtual Technologies Group": "virtualtechnologygroupllc", XPRIZE: "xprize",
  },
  lever: {
    Careology: "careology", "Fetch Package": "fetchpackage", "IMO Health": "imo-online", "Innovative Solutions": "innovativesol-2",
    "Mayer LLP": "mayer-llp", Penrod: "penrodsoftware", "Pine Services Group": "pine-services", Proof: "proof", "UltraViolet Cyber": "uvcyber",
    "Villa Homes": "villa-homes", "VISO TRUST": "visotrust",
  },
  personio: {
    Stelia: "stelia",
  },
  pinpoint: {
    "Align Technology": "jobs-aligntech", "Astrana Health": "astranahealth", Checkit: "checkit", "Crawford Technologies": "crawfordtech",
    "Davies Group": "davies", "Flatirons Solutions": "flatironssolutions", "O.R. Colan Associates": "orcolan", SummitK12: "summitk12",
    "Tax Alchemy": "taxalchemy", "The Duke of Edinburgh's Award": "dofe", "The Rise Collective": "rise-collective",
    "Western Global": "western-global",
  },
  recruitee: {
    Carbonfuture: "carbonfuture",
  },
  rippling: {
    "Alpha Compute": "alpha-compute", BetterComp: "bettercomp", Branch: "branchfurniture", "Bryson Gillette": "bryson-gillette", Capacity: "capacity",
    CounselFi: "counselfi", "Eat Real": "eat-real", Elegen: "elegen", "ePac Flexible Packaging": "epac-careers",
    "Fortus Federal": "fortus-federal-technologies-inc", "Galvanize Therapeutics": "galvanizetherapeutics", Honeymoon: "honeymoon",
    Imagineeer: "imagineeer", Kion: "kion", "Leaf International Corporation": "leafagriculture", Livewire: "livewire", PreVeil: "preveil",
    "QE Solar": "qesolar", RBW: "rbw", "Sedron Technologies": "sedron-technologies-llc", ThreePlusOne: "threeone", Todyl: "todyl-inc",
    "TopDog Law": "topdoglaw", TrueCar: "truecar", Upserve: "upserve-careers", Willow: "willow", Zixi: "zixi",
  },
  teamtailor: {
    Movemedical: "movemedical.na", "Positively Partners": "positivelypartners", "SprintRay Inc.": "sprintray-demo.na",
    "The Health Initiative": "thehealthinitiative-cis0gs.na", "Vitrolife Group": "vitrolife",
  },
  workable: {
    "Center for Industrial Progress": "center-for-industrial-progress-1", Gridium: "gridium", ModernIT: "modern-it", Saalex: "saalex",
    UndauntedK12: "undauntedk12",
  },
  zoho: {
    "MASS Tech LLC": "masstechllc.com", "Twenty20 Systems": "twenty20sys.com", "Westwise Group": "westwisegroup.com",
  },
};

const list = (boards: Boards, only?: "remote"): Board[] => Object.entries(boards).flatMap(([ats, tokens]) =>
  Object.entries(tokens).map(([name, token]) => ({ name, ats: ats as Ats, token, ...(only && { only }) })));

export const REMOTE_COMPANIES: Board[] = [...list(REMOTE_ONLY, "remote"), ...list(WHOLE)];
