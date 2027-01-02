"""The information pages: /guides/ and /guides/<slug>/, in English and Arabic.

Each text is a pair: (English, Arabic). Facts here were checked against the sources listed on the page.
build_pages.py turns this into pages. {playa} and the like become that project's lowest price, from the site's own data.
"""
import json
from pathlib import Path

import prices

DATA = Path(__file__).resolve().parent.parent / "data"


def _lowest():
    """Lowest price per project, in millions: the developer's units and the homes listed in portfolio.json."""
    inv, low = json.loads((DATA / "inventory.json").read_text()), {}
    at = inv["fields"].index("price")
    for u in inv["units"]:
        if u[at]:
            low.setdefault(u[0], []).append(u[at])
    for p in json.loads((DATA / "portfolio.json").read_text())["projects"]:
        low.setdefault(p["id"], []).extend(x["from"] for x in p.get("homes") or [] if x.get("from"))
    return {k: f"{min(v) / 1e6:.2f}".rstrip("0").rstrip(".") for k, v in low.items() if v}


PRICE = _lowest()


def _example(key, project, plan_id):
    """A worked example for the instalments guide: the cheapest home on that plan, as {key-price}, {key-1}, {key-2}, {key-each}, {key-n}, {key-years}."""
    price = min(x["price"] for x in prices.UNITS if x["project"] == project and x["plan"] == plan_id and x["price"])
    pl = prices.PLANS[plan_id]["plans"][0]
    a, b = pl["down"]
    for k, v in {"price": price, "1": price * a / 100, "2": price * b / 100, "each": price * (100 - a - b) / 100 / pl["installments"], "n": pl["installments"], "years": pl["years"]}.items():
        PRICE[f"{key}-{k}"] = f"{round(v):,}"


for _x in (("ex-urban", "newkairo", "nk-urban"), ("ex-ivy", "ivy", "ivy-evergreen"), ("ex-seashell", "seashell-rah", "sr-p12"), ("ex-golf", "newkairo", "nk-golf")):
    _example(*_x)


def _fill(x):
    """Puts the prices into every text."""
    if isinstance(x, str):
        for k, v in PRICE.items():
            x = x.replace("{" + k + "}", v)
        return x
    return type(x)(_fill(y) for y in x) if isinstance(x, (list, tuple)) else {k: _fill(v) for k, v in x.items()} if isinstance(x, dict) else x


GUIDES = [
    {
        "slug": "newgiza", "theme": "newgiza", "image": "assets/img/newgiza/ng-hero", "projects": ["newgiza", "artlife", "meditown"],
        "name": ("NEWGIZA", "نيو جيزة"),
        "title": ("NEWGIZA guide: location, golf, university and homes", "دليل نيو جيزة NEWGIZA: الموقع والجولف والجامعة والوحدات"),
        "desc": ("What NEWGIZA is, where it sits, who built it and what is inside: 1,550 acres by the Giza plateau with golf, a university, a hospital and a sporting club.",
                 "كل ما تريد معرفته عن نيو جيزة: الموقع، من بناها، وماذا بداخلها. 1,550 فداناً قرب هضبة الأهرامات، وملعب جولف وجامعة ومستشفى ونادٍ رياضي."),
        "lede": ("A city of its own, built around an old quarry beside the Giza plateau.", "مدينة كاملة بُنيت حول محجر قديم بجوار هضبة الأهرامات."),
        "facts": [(("Area", "المساحة"), ("1,550+ acres", "أكثر من 1,550 فداناً")), (("Location", "الموقع"), ("KM 22, Cairo–Alexandria Desert Road", "الكيلو 22، طريق مصر الإسكندرية الصحراوي")),
                  (("Started", "البداية"), ("2006", "2006")), (("Golf", "الجولف"), ("18 holes", "18 حفرة"))],
        "sections": [
            (("Where it is", "أين تقع"), [("NEWGIZA is in West Cairo, at kilometre 22 on the Cairo–Alexandria Desert Road. The land is high, and from parts of it you can see the Pyramids.",
                                          "تقع نيو جيزة في غرب القاهرة، عند الكيلو 22 على طريق مصر الإسكندرية الصحراوي. الأرض مرتفعة، ومن بعض أجزائها ترى الأهرامات.")]),
            (("How it began", "كيف بدأت"), [("The company behind it was founded in 2006 as NEWGIZA, by Mahmoud El Gammal and Salah Diab. The idea was a full city rather than a compound of houses: places to live, study, work, play and be treated, inside one plan.",
                                            "تأسست الشركة عام 2006 باسم نيو جيزة على يد محمود الجمال وصلاح دياب. كانت الفكرة مدينة كاملة لا مجرد كومباوند: أماكن للسكن والدراسة والعمل والرياضة والعلاج داخل مخطط واحد.")]),
            (("What is inside", "ماذا بداخلها"), [("Newgiza University has worked with University College London since 2016, and King's College London helped design its business degree from 2017.",
                                                  "تتعاون جامعة نيو جيزة مع جامعة كوليدج لندن UCL منذ 2016، وساعدت كينجز كوليدج لندن في تصميم برنامج إدارة الأعمال منذ 2017."),
                                                 ("There is also an 18-hole golf course, the sporting club, international schools, and a health district with the New Giza University Hospital and the Meditown clinics.",
                                                  "وتضم أيضاً ملعب جولف من 18 حفرة، والنادي الرياضي، ومدارس دولية، وحياً طبياً به مستشفى جامعة نيو جيزة وعيادات ميديتاون.")]),
            (("What you can buy today", "ما المتاح اليوم"), [("NEWGIZA is a lived-in city, so most developer homes are cash sales close to handover. The newer part, Artlife, holds Cypher, the apartments run by Autograph Collection, with payment over six years.",
                                                               "نيو جيزة مدينة مسكونة، لذلك معظم وحدات المطور تُباع كاش وقريبة من التسليم. الجزء الأحدث هو آرت لايف، وفيه سايفر، الشقق التي تديرها أوتوجراف كوليكشن، بالتقسيط على ست سنوات."),
                                                                                                            ("Developer homes start from {newgiza} million pounds in cash. Clinics at Meditown and offices at Pixel Labs and Sudoku are sold separately.",
                                                                                                             "تبدأ وحدات المطور من {newgiza} مليون جنيه كاش. وتُباع عيادات ميديتاون ومكاتب بيكسل لابز وسودوكو بشكل منفصل.")]),
            (("The neighbourhoods", "الأحياء"), [("The city is divided into neighbourhoods you can walk around. Names you will hear include Westridge, Kingsrange and District One. Ask which one a home is in, because the distance to the golf, the schools and the club changes with it.",
                                                "المدينة مقسمة إلى أحياء يمكنك التجول فيها سيراً. من الأسماء التي ستسمعها ويستريدج وكينجزرينج وديستركت وان. اسأل دائماً عن الحي، لأن المسافة إلى الجولف والمدارس والنادي تتغير معه.")]),
        ],
        "faq": [(("How much is a home in NEWGIZA?", "كم أسعار نيو جيزة؟"), ("Developer homes start from {newgiza} million Egyptian pounds in cash. Resale prices depend on the home.", "تبدأ وحدات المطور من {newgiza} مليون جنيه كاش، وأسعار إعادة البيع حسب الوحدة.")),
                (("Who owns NEWGIZA?", "من هو مالك نيو جيزة؟"), ("Mahmoud El Gammal and Salah Diab founded it in 2006. El Gammal went on to set up G Developments.", "أسسها محمود الجمال وصلاح دياب عام 2006، ثم أسس الجمال جي ديفلوبمنتس.")),
                (("Where is NEWGIZA?", "أين تقع نيو جيزة؟"), ("At KM 22 on the Cairo–Alexandria Desert Road, in West Cairo.", "عند الكيلو 22 على طريق مصر الإسكندرية الصحراوي، غرب القاهرة."))],
        "sources": [("UCL", "https://www.ucl.ac.uk/medical-sciences/news/2023/nov/ucl-and-new-giza-university-strengthen-relationship-renewed-health-sciences-collaboration"), ("King's College London", "https://www.kcl.ac.uk/news/kings-business-school-signs-agreement-with-new-giza-university-2")],
    },
    {
        "slug": "newkairo", "theme": "krypton", "image": "assets/img/newkairo/nk-aerial", "projects": ["krypton", "golf-views", "neon-views", "urban-living"],
        "name": ("NEWKAIRO", "نيو كايرو"),
        "title": ("NEWKAIRO guide: location, golf, phases and prices", "دليل نيو كايرو NEWKAIRO: الموقع والجولف والمراحل والأسعار"),
        "desc": ("A plain guide to NEWKAIRO in New Heliopolis: where it is, its 18-hole golf course, The Boulevard, and how Krypton, Golf Views, Neon Views and Urban Living differ.",
                 "دليل واضح لنيو كايرو في هليوبوليس الجديدة: الموقع، ملعب الجولف بـ 18 حفرة، البوليفارد، والفرق بين كريبتون وجولف فيوز ونيون فيوز وأوربان ليفنج."),
        "lede": ("The NEWGIZA idea, brought to East Cairo and built around an 18-hole course.", "فكرة نيو جيزة في شرق القاهرة، حول ملعب جولف من 18 حفرة."),
        "facts": [(("Location", "الموقع"), ("Cairo–Suez Road, opposite Madinaty", "طريق القاهرة السويس، أمام مدينتي")), (("Built area", "المباني"), ("13% of the land", "13% من الأرض")),
                  (("Golf", "الجولف"), ("18 holes", "18 حفرة")), (("Plans", "السداد"), ("5% down, up to 8 years", "مقدم 5% وحتى 8 سنوات"))],
        "sections": [
            (("Where it is", "أين تقع"), [("NEWKAIRO is in New Heliopolis, on the Cairo–Suez Road opposite Madinaty. Its main gate opens onto the road.",
                                          "تقع نيو كايرو في هليوبوليس الجديدة على طريق القاهرة السويس أمام مدينتي، وبوابتها الرئيسية على الطريق مباشرة.")]),
            (("How the city is planned", "كيف خُططت المدينة"), [("Only 13% of the land is built. The rest is golf, parks, schools and The Boulevard, a shopping street with its own electric tram. The plan has three international schools, a university campus, two sports clubs and a medical hub.",
                                                                "المباني تشغل 13% فقط من الأرض، والباقي جولف وحدائق ومدارس والبوليفارد، وهو شارع تجاري له ترام كهربائي. يضم المخطط ثلاث مدارس دولية وحرماً جامعياً وناديين رياضيين ومركزاً طبياً.")]),
            (("Which phase suits you", "أي مرحلة تناسبك"), [("Golf Views is for villas on the fairway. Neon Views has townhouses and villas around gardens and small lakes, delivered finished. Urban Living has finished apartments with one to four bedrooms.",
                                                          "جولف فيوز للفيلات المطلة على الملعب. نيون فيوز به تاون هاوس وفيلات حول الحدائق والبحيرات الصغيرة، بتشطيب كامل. أوربان ليفنج شقق متشطبة من غرفة إلى أربع غرف."),
                                                         ("Krypton is serviced apartments above The Boulevard. EOIs are open now for Blocks 3 and 4.",
                                                          "كريبتون شقق فندقية فوق البوليفارد. باب إبداء الرغبة EOI مفتوح الآن لبلوك 3 وبلوك 4.")]),
        ],
        "faq": [(("Who is the developer of NEWKAIRO?", "من هو مطور نيو كايرو؟"), ("G Developments, led by Mahmoud El Gammal, who also built NEWGIZA.", "جي ديفلوبمنتس برئاسة محمود الجمال، الذي بنى نيو جيزة أيضاً.")),
                (("How do I pay?", "كيف يتم السداد؟"), ("On the current plan, 5% at signing, 5% after three months and the rest in equal instalments every three months, over up to eight years.", "في النظام الحالي 5% عند التعاقد و5% بعد ثلاثة أشهر، والباقي أقساط متساوية كل ثلاثة أشهر حتى ثماني سنوات."))],
        "sources": [],
    },
    {
        "slug": "golf", "theme": "golf-views", "image": "assets/img/golf/golf-teeview-aerial", "projects": ["golf-views", "newgiza", "ein-bay", "ein-resort"],
        "name": ("The golf courses", "ملاعب الجولف"),
        "title": ("NEWGIZA and NEWKAIRO golf: who designed the courses", "ملعب جولف نيو جيزة ونيو كايرو: من صممهما وأهم المعلومات"),
        "desc": ("The NEWGIZA golf course was the last design by Thomson Perrett & Lobb. Its story, its numbers, and the courses at NEWKAIRO and Ein Bay.",
                 "ملعب جولف نيو جيزة هو آخر تصميم لشركة طومسون بيريت أند لوب. قصته وأرقامه، وملعبا نيو كايرو وعين باي."),
        "lede": ("A course in an old quarry with the Pyramids in view, and the two that followed the same idea.", "ملعب في محجر قديم يطل على الأهرامات، وملعبان على الفكرة نفسها."),
        "facts": [(("Designer", "المصمم"), ("Thomson Perrett & Lobb", "طومسون بيريت أند لوب")), (("Opened", "الافتتاح"), ("2019", "2019")), (("Par", "البار"), ("72", "72")), (("Length", "الطول"), ("About 7,100 yards", "حوالي 7,100 ياردة"))],
        "sections": [
            (("Who made the NEWGIZA course", "من صمم ملعب نيو جيزة"), [("It was designed by Thomson Perrett & Lobb. Peter Thomson was an Australian golfer who won The Open five times. His partners were the architects Ross Perrett and Tim Lobb. Thomson died in 2018, and NEWGIZA was the firm's final design.",
                                                                       "صممته شركة طومسون بيريت أند لوب. بيتر طومسون لاعب جولف أسترالي فاز ببطولة بريطانيا المفتوحة خمس مرات، وشريكاه هما المعماريان روس بيريت وتيم لوب. توفي طومسون عام 2018، وكان ملعب نيو جيزة آخر تصميم للشركة.")]),
            (("How it plays", "كيف يُلعب"), [("The 18 holes run through a former quarry, so there are rock walls and real changes in height, which is rare in Cairo. The best known is the fourth, a par 3 with the Pyramids behind it. The course opened in 2019.",
                                              "تمر الحفر الـ 18 داخل محجر سابق، فتجد حوائط صخرية وفروقاً حقيقية في الارتفاع، وهو أمر نادر في القاهرة. أشهرها الحفرة الرابعة، بار 3 والأهرامات خلفها. افتُتح الملعب عام 2019.")]),
            (("NEWKAIRO Golf", "جولف نيو كايرو"), [("East Cairo gets its own 18-hole championship course, with a lake, a clubhouse and a golf hotel. The villas of Golf Views stand beside it, in rows set apart by planting.",
                                                     "لشرق القاهرة ملعبه الخاص: 18 حفرة بمواصفات البطولات، مع بحيرة ونادٍ وفندق جولف. فيلات جولف فيوز بجواره، في صفوف تفصل بينها المساحات الخضراء.")]),
            (("Golf by the Red Sea", "الجولف على البحر الأحمر"), [("Ein Bay, at KM 34 on the Suez–Sokhna Road, is part of the 27-hole Sokhna Golf Club, so you can play through the winter.",
                                                                  "عين باي، عند الكيلو 34 على طريق السويس السخنة، جزء من نادي السخنة للجولف بـ 27 حفرة، فتلعب طوال الشتاء.")]),
        ],
        "faq": [(("Who designed the NEWGIZA golf course?", "من صمم ملعب جولف نيو جيزة؟"), ("Thomson Perrett & Lobb, the firm of five-time Open champion Peter Thomson with Ross Perrett and Tim Lobb.", "طومسون بيريت أند لوب، شركة بيتر طومسون الفائز ببطولة بريطانيا المفتوحة خمس مرات، مع روس بيريت وتيم لوب.")),
                (("How many holes does it have?", "كم عدد حفر الملعب؟"), ("Eighteen, with a par of 72.", "ثماني عشرة حفرة، والبار 72."))],
        "sources": [("Golf Course Architecture", "https://www.golfcoursearchitecture.net/content/new-course-near-egypts-pyramids-opens-for-play"), ("Golf Business News", "https://golfbusinessnews.com/news/courses/newgiza-course-in-cairo-hailed-as-instant-classic/"), ("Top 100 Golf Courses", "https://www.top100golfcourses.com/golf-course/newgiza/reviews")],
    },
    {
        "slug": "meditown", "theme": "meditown", "image": "assets/img/meditown/md-aerial", "projects": ["meditown", "newgiza"],
        "name": ("Meditown and the hospital", "ميديتاون والمستشفى"),
        "title": ("Meditown and New Giza University Hospital: a guide", "ميديتاون ومستشفى جامعة نيو جيزة: دليل الحي الطبي"),
        "desc": ("How the NEWGIZA health district fits together: the university hospital opened in December 2025, who runs it, and the Meditown clinics for doctors.",
                 "كيف يعمل الحي الطبي في نيو جيزة: مستشفى الجامعة الذي افتُتح في ديسمبر 2025، ومن يديره، وعيادات ميديتاون للأطباء."),
        "lede": ("A working hospital, a medical school and clinics for sale, side by side.", "مستشفى يعمل بالفعل، وكلية طب، وعيادات للبيع، جنباً إلى جنب."),
        "facts": [(("Hospital opened", "افتتاح المستشفى"), ("30 December 2025", "30 ديسمبر 2025")), (("Beds", "الأسرّة"), ("138", "138")), (("Operating theatres", "غرف العمليات"), ("7", "7")), (("Clinics", "العيادات"), ("From 80 m²", "من 80 م²"))],
        "sections": [
            (("The hospital", "المستشفى"), [("New Giza University Hospital was opened by Prime Minister Mostafa Madbouly on 30 December 2025, with 138 beds and seven operating theatres. It is a teaching hospital for the university next door.",
                                            "افتتح رئيس الوزراء مصطفى مدبولي مستشفى جامعة نيو جيزة في 30 ديسمبر 2025، بسعة 138 سريراً وسبع غرف عمليات. وهو مستشفى تعليمي للجامعة المجاورة.")]),
            (("Who built it and who runs it", "من بناه ومن يديره"), [("Rowad Modern Engineering built it and handed it over in April 2024. Elevate runs it, and has an agreement with Guy's and St Thomas', one of the large NHS trusts in London.",
                                                                     "نفذته شركة رواد الهندسة الحديثة وسلمته في أبريل 2024. تديره مجموعة إليفيت، ولديها اتفاق مع مؤسسة جايز وسانت توماس، إحدى مؤسسات الصحة الوطنية الكبرى في لندن.")]),
            (("Meditown", "ميديتاون"), [("Meditown is the clinics beside it. They are delivered fully finished, from 80 m², for doctors who want to own their practice. Blocks B1 and B2 are handed over in six months, and B3 and B4 can be paid over six years.",
                                        "ميديتاون هي العيادات المجاورة للمستشفى. تُسلم متشطبة بالكامل من 80 م² للأطباء الراغبين في امتلاك عياداتهم. بلوك B1 وB2 تسليم خلال ستة أشهر، وB3 وB4 بالتقسيط حتى ست سنوات.")]),
        ],
        "faq": [(("Is the hospital open?", "هل المستشفى مفتوح؟"), ("Yes. It was inaugurated on 30 December 2025.", "نعم، افتُتح رسمياً في 30 ديسمبر 2025.")),
                (("Can I buy a clinic?", "هل يمكنني شراء عيادة؟"), ("Yes. Meditown clinics start from 80 m², with cash and instalment plans.", "نعم، تبدأ عيادات ميديتاون من 80 م² كاش أو بالتقسيط."))],
        "sources": [("Ahram Online", "https://english.ahram.org.eg/NewsContent/1/1236/559574/Egypt/Health/PM-Madbouly-opens-bed-New-Giza-University-Hospital.aspx"), ("Elsewedy Electric", "https://elsewedyelectric.com/en/news-room/rowad-modern-engineering-celebrates-completion-of-state-of-the-art-newgiza-university-hospital/"), ("Zawya", "https://www.zawya.com/en/press-release/companies-news/elevate-capital-achieves-milestone-agreement-with-guys-and-st-thomas-nhs-foundation-trust-for-new-giza-university-hospital-544942")],
    },
    {
        "slug": "ivy", "theme": "ivy", "image": "assets/img/ivy/ivy-lake-onsite", "projects": ["ivy"],
        "name": ("IVY and IVY Lakes", "آيفي وآيفي ليكس"),
        "title": ("IVY New Zayed and the IVY Lakes launch: a guide", "آيفي نيو زايد وطرح آيفي ليكس IVY Lakes: الأسعار والموعد"),
        "desc": ("IVY in New Zayed: the 17-acre lake, The King's School Canterbury Cairo, and IVY Lakes, launching 20 January 2027 from 19.7 million pounds.",
                 "آيفي في نيو زايد: بحيرة 17 فداناً، مدرسة كينجز كانتربري القاهرة، وطرح آيفي ليكس يوم 20 يناير 2027 بأسعار تبدأ من 19.7 مليون جنيه."),
        "lede": ("A low-rise town around a lake in New Zayed, with a new phase on the way.", "مدينة منخفضة الارتفاع حول بحيرة في نيو زايد، ومرحلة جديدة في الطريق."),
        "facts": [(("IVY Lakes launch", "طرح آيفي ليكس"), ("20 January 2027", "20 يناير 2027")), (("From", "تبدأ من"), ("19.7M EGP", "19.7 مليون جنيه")), (("Lake", "البحيرة"), ("17 acres", "17 فداناً")), (("Masterplan", "المخطط"), ("Alchemy Architecture", "ألكيمي أركيتكتشر"))],
        "sections": [
            (("The place", "المكان"), [("IVY is in New Zayed, off the Cairo–Alexandria Desert Road. Alchemy Architecture planned it as a low-rise town around a 17-acre lake, with the IVYPARK sports club and The King's School Canterbury Cairo inside the gates.",
                                       "تقع آيفي في نيو زايد على طريق مصر الإسكندرية الصحراوي. خططتها ألكيمي أركيتكتشر كمدينة منخفضة الارتفاع حول بحيرة 17 فداناً، وبداخلها نادي آيفي بارك الرياضي ومدرسة كينجز كانتربري القاهرة.")]),
            (("IVY Lakes, the new phase", "آيفي ليكس، المرحلة الجديدة"), [("IVY Lakes launches on 20 January 2027. Twin houses start from 197 m² and 19.7 million pounds, twin houses with a penthouse from 237 m² and 23.7 million, and stand-alone villas with a penthouse from 260 m² and 33 million.",
                                                                          "يُطرح آيفي ليكس يوم 20 يناير 2027. يبدأ التوين هاوس من 197 م² بسعر 19.7 مليون جنيه، والتوين هاوس مع بنتهاوس من 237 م² بسعر 23.7 مليون، والفيلا المستقلة مع بنتهاوس من 260 م² بسعر 33 مليون."),
                                                                         ("The balance is paid over eight years. The down payment and the delivery date are announced at launch.", "يُسدد الباقي على ثماني سنوات. يُعلن المقدم وموعد التسليم عند الطرح.")]),
            (("Homes you can buy now", "وحدات متاحة الآن"), [("Apartments, townhomes and villas in the current phases come fully finished, with 5% down, 5% after three months and seven years to pay.",
                                                             "الشقق والتاون هوم والفيلات في المراحل الحالية متشطبة بالكامل، بمقدم 5% ثم 5% بعد ثلاثة أشهر والباقي على سبع سنوات.")]),
        ],
        "faq": [(("When does IVY Lakes launch?", "متى يُطرح آيفي ليكس؟"), ("On 20 January 2027.", "يوم 20 يناير 2027.")),
                (("What is the cheapest home in IVY Lakes?", "ما أقل سعر في آيفي ليكس؟"), ("A 197 m² twin house, from 19.7 million Egyptian pounds.", "توين هاوس 197 م² يبدأ من 19.7 مليون جنيه."))],
        "sources": [],
    },
    {
        "slug": "g-developments", "theme": "newgiza", "image": "assets/img/newgiza/ng-aerial", "projects": ["newgiza", "ivy", "seashell-rah", "playa-rah", "krypton"],
        "name": ("G Developments", "جي ديفلوبمنتس"),
        "title": ("G Developments: history, projects and founder", "جي ديفلوبمنتس G Developments: تاريخها ومشروعاتها ومؤسسها"),
        "desc": ("The story of G Developments: what Mahmoud El Gammal built first, from City View to NEWGIZA and Hacienda Red, and where the company builds today.",
                 "قصة جي ديفلوبمنتس: ما بناه محمود الجمال أولاً، من سيتي فيو إلى نيو جيزة وهاسيندا ريد، وأين تبني الشركة اليوم."),
        "lede": ("The company Mahmoud El Gammal set up after City View, NEWGIZA and Hacienda Red.", "الشركة التي أسسها محمود الجمال بعد سيتي فيو ونيو جيزة وهاسيندا ريد."),
        "facts": [(("Led by", "برئاسة"), ("Mahmoud El Gammal", "محمود الجمال")), (("Current projects", "المشروعات الحالية"), ("5", "5")), (("Homes", "الوحدات"), ("10,420", "10,420")), (("Land", "الأرض"), ("2,800 acres", "2,800 فدان"))],
        "sections": [
            (("What came first", "البداية"), [("Before G Developments there were City View, NEWGIZA and Hacienda Red. NEWGIZA began in 2006, founded by El Gammal with Salah Diab, and grew into a full city beside the Pyramids.", "قبل جي ديفلوبمنتس كانت سيتي فيو ونيو جيزة وهاسيندا ريد. بدأت نيو جيزة عام 2006 على يد الجمال مع صلاح دياب، وأصبحت مدينة كاملة بجوار الأهرامات."),
                ("The company itself describes its family business in property as going back to 1955.", "وتذكر الشركة أن عمل العائلة في العقارات يعود إلى عام 1955.")]),
            (("The coast", "الساحل"), [("Seashell at Sidi Abdelrahman came next, then Playa at Ghazala Bay. The last phase of the first Seashell was handed over in July 2020, according to Al Borsa newspaper. Seashell Ras El Hekma and Playa Ras El Hekma followed further west.", "ثم جاءت سي شيل في سيدي عبد الرحمن، وبعدها بلايا في خليج غزالة. سُلمت آخر مراحل سي شيل الأولى في يوليو 2020 حسب جريدة البورصة. وتلتها سي شيل رأس الحكمة وبلايا رأس الحكمة غرباً.")]),
            (("Cairo today", "القاهرة اليوم"), [("NEWKAIRO, in New Heliopolis, is the company's city in East Cairo. IVY is in New Zayed in the west, and its next phase, IVY Lakes, launches on 20 January 2027.", "نيو كايرو في هليوبوليس الجديدة هي مدينة الشركة في شرق القاهرة. وآيفي في نيو زايد غرباً، ومرحلتها التالية آيفي ليكس تُطرح يوم 20 يناير 2027.")]),
            (("What its projects have in common", "ما يجمع مشروعاتها"), [("Two habits run through them. Most of the land stays open: buildings cover 13% of NEWKAIRO. And something people use every day sits in the middle, such as a school, a golf course, a lake or a beach club.", "عادتان تتكرران. معظم الأرض تبقى مفتوحة: المباني 13% من نيو كايرو. وفي القلب شيء يستخدمه الناس كل يوم، مثل مدرسة أو ملعب جولف أو بحيرة أو نادٍ على الشاطئ.")]),
        ],
        "faq": [
            (("Is G Developments the same as NEWGIZA?", "هل جي ديفلوبمنتس هي نفسها نيو جيزة؟"), ("No. NEWGIZA came first. G Developments is the company Mahmoud El Gammal set up after it, and NEWGIZA homes are still sold here.", "لا، نيو جيزة جاءت أولاً، وجي ديفلوبمنتس هي الشركة التي أسسها محمود الجمال بعدها، وما زالت وحدات نيو جيزة تُباع هنا.")),
            (("Who is the CEO of G Developments?", "من هو الرئيس التنفيذي لشركة جي ديفلوبمنتس؟"), ("Mahmoud El Gammal.", "محمود الجمال.")),
            (("What has G Developments built?", "ما مشروعات جي ديفلوبمنتس؟"), ("NEWKAIRO in East Cairo, IVY in New Zayed, and Seashell, Seashell Ras El Hekma, Playa and Playa Ras El Hekma on the North Coast.", "نيو كايرو في شرق القاهرة، وآيفي في نيو زايد، وسي شيل وسي شيل رأس الحكمة وبلايا وبلايا رأس الحكمة في الساحل الشمالي.")),
            (("Who runs this site?", "من يدير هذا الموقع؟"), ("A salesperson from G Developments, to help you compare homes, prices and payment plans. The company's corporate website is thegdevelopments.com.", "مسؤول مبيعات من جي ديفلوبمنتس، لمساعدتك في مقارنة الوحدات والأسعار وأنظمة السداد. وموقع الشركة هو thegdevelopments.com.")),
        ],
        "sources": [("G Developments", "https://www.thegdevelopments.com/"), ("Al Borsa", "https://alborsaanews.com/2020/12/30/1409708")],
    },
    {
        "slug": "mahmoud-el-gammal", "theme": "artlife", "image": "assets/img/newgiza/ng-hog", "projects": ["newgiza", "krypton", "ivy", "seashell-rah", "playa"],
        "name": ("Mahmoud El Gammal", "محمود الجمال"),
        "title": ("Mahmoud El Gammal: the founder behind NEWGIZA", "محمود الجمال: مؤسس نيو جيزة وجي ديفلوبمنتس"),
        "desc": ("Who is Mahmoud El Gammal, co-founder of NEWGIZA and head of G Developments? His education, the companies he led and the places he built.",
                 "من هو محمود الجمال، الشريك المؤسس لنيو جيزة ورئيس جي ديفلوبمنتس؟ دراسته والشركات التي قادها والأماكن التي بناها."),
        "lede": ("The developer who set out to build a city instead of a compound.", "المطور الذي أراد بناء مدينة لا مجرد كومباوند."),
        "facts": [(("Full name", "الاسم الكامل"), ("Mahmoud Yehia Ali El Gammal", "محمود يحيى علي الجمال")), (("Studied at", "الدراسة"), ("Cairo University, 1976", "جامعة القاهرة، 1976")), (("Co-founded", "شارك في تأسيس"), ("NEWGIZA, 2006", "نيو جيزة، 2006")), (("Role", "المنصب"), ("Co-founder and chief executive", "شريك مؤسس ورئيس تنفيذي"))],
        "sections": [
            (("Before NEWGIZA", "قبل نيو جيزة"), [("Mahmoud El Gammal graduated from Cairo University in 1976. Business records list him as chairman and chief executive of Galalah for Touristic Investment.",
                                                 "تخرج محمود الجمال في جامعة القاهرة عام 1976. وتذكر سجلات الأعمال أنه كان رئيساً لمجلس الإدارة ورئيساً تنفيذياً لشركة جلالة للاستثمار السياحي.")]),
            (("Building a city", "بناء مدينة"), [("In 2006 he founded NEWGIZA with Salah Diab, and led it as chief executive. The city they planned beside the Giza plateau has homes, a university, a hospital and a golf course by the firm of Peter Thomson, five times winner of The Open.",
                                                "في 2006 أسس نيو جيزة مع صلاح دياب وتولى رئاستها التنفيذية. تضم المدينة التي خططاها بجوار هضبة الأهرامات وحدات سكنية وجامعة ومستشفى وملعب جولف من تصميم شركة بيتر طومسون، الفائز ببطولة بريطانيا المفتوحة خمس مرات.")]),
            (("On the North Coast", "في الساحل الشمالي"), [("Seashell is his too. In December 2020 Al Borsa newspaper reported that his company, Seashell Real Estate, had handed over the last phase of the Sidi Abdelrahman resort that July and had started Playa on Ghazala Bay.",
                                                       "سي شيل أيضاً من مشروعاته. في ديسمبر 2020 ذكرت جريدة البورصة أن شركته سي شيل العقارية سلمت آخر مراحل قرية سيدي عبد الرحمن في يوليو من العام نفسه، وبدأت مشروع بلايا على خليج غزالة.")]),
            (("After NEWGIZA", "بعد نيو جيزة"), [("After City View, NEWGIZA and Hacienda Red he set up G Developments, which builds on the North Coast, in New Zayed and in East Cairo. The pattern stays: land left open, and a school, a club or a golf course at the centre.",
                                                "بعد سيتي فيو ونيو جيزة وهاسيندا ريد أسس جي ديفلوبمنتس، التي تبني في الساحل الشمالي ونيو زايد وشرق القاهرة. والأسلوب واحد: مساحات مفتوحة، وفي القلب مدرسة أو نادٍ أو ملعب جولف.")]),
        ],
        "faq": [(("Who founded NEWGIZA?", "من أسس نيو جيزة؟"), ("Mahmoud El Gammal and Salah Diab, in 2006.", "محمود الجمال وصلاح دياب عام 2006.")),
                (("What does Mahmoud El Gammal do today?", "ما منصب محمود الجمال اليوم؟"), ("He is the chief executive of G Developments.", "هو الرئيس التنفيذي لشركة جي ديفلوبمنتس.")),
                (("Which projects has he built?", "ما أهم مشروعات محمود الجمال؟"), ("City View, NEWGIZA, IVY and NEWKAIRO around Cairo, and Hacienda Red, Seashell and Playa on the North Coast.", "سيتي فيو ونيو جيزة وآيفي ونيو كايرو حول القاهرة، وهاسيندا ريد وسي شيل وبلايا في الساحل الشمالي."))],
        "sources": [("Al Borsa", "https://alborsaanews.com/2020/12/30/1409708"), ("MarketScreener", "https://www.marketscreener.com/insider/MAHMOUD-YEHIA-ALI-EL-GAMMAL-A1YKOU"), ("Dun & Bradstreet", "https://www.dnb.com/business-directory/company-profiles.new_giza_for_real_estate_development_sae.9a4e8c5035b71eb88607de7b00972fd9.html")],
    },
    {
        "slug": "seashell", "theme": "seashell-rah", "image": "assets/img/seashell-rah/sr-hero", "projects": ["seashell-rah", "seashell"],
        "name": ("Seashell", "سي شيل"),
        "title": ("Seashell North Coast: Ras El Hekma and Sidi Abdelrahman", "سي شيل الساحل الشمالي Seashell: رأس الحكمة وسيدي عبد الرحمن"),
        "desc": ("There are two Seashell resorts on the North Coast. Where each one is, what it costs, how you pay, and which one is ready to live in.",
                 "في الساحل الشمالي قريتان باسم سي شيل. أين تقع كل واحدة، وأسعارها، وطريقة السداد، وأيهما جاهزة للسكن الآن."),
        "lede": ("Two resorts share the name: one you can use this summer, and one still being built.", "قريتان بالاسم نفسه: واحدة جاهزة لهذا الصيف، والثانية ما زالت تحت الإنشاء."),
        "facts": [(("Seashell, the first", "سي شيل الأولى"), ("KM 135, Sidi Abdelrahman", "الكيلو 135، سيدي عبد الرحمن")), (("Seashell Ras El Hekma", "سي شيل رأس الحكمة"), ("KM 194", "الكيلو 194")),
                  (("Beach at Ras El Hekma", "شاطئ رأس الحكمة"), ("1.6 km", "1.6 كم")), (("Ras El Hekma from", "رأس الحكمة تبدأ من"), ("{seashell-rah}M EGP", "{seashell-rah} مليون جنيه"))],
        "sections": [
            (("The first Seashell", "سي شيل الأولى"), [("The original resort is at kilometre 135, on Sidi Abdelrahman bay. Al Borsa newspaper reported that it covers about one million square metres, that buildings take up 20% of it, and that its last phase was handed over in July 2020.",
                                                       "تقع القرية الأصلية عند الكيلو 135 على خليج سيدي عبد الرحمن. ذكرت جريدة البورصة أن مساحتها حوالي مليون متر مربع، وأن المباني 20% منها، وأن آخر مراحلها سُلمت في يوليو 2020."),
                                                      ("It is lived in, with the restaurants and shops of Seashell Walk. The resort is sold out. Homes come up for resale directly through the company.",
                                                       "القرية مسكونة، وبها مطاعم ومحلات سي شيل ووك. القرية مباعة بالكامل، وتتوفر وحدات إعادة بيع مباشرة من خلال الشركة.")]),
            (("Seashell Ras El Hekma", "سي شيل رأس الحكمة"), [("The newer one is further west, at kilometre 194, with 1.6 km of private beach and lagoons you can swim in. It is released in parts: Lagoon View came in August 2025, and the Waterfront homes in June 2026.",
                                                              "الأحدث تقع غرباً عند الكيلو 194، ولها 1.6 كم من الشاطئ الخاص ولاجونات للسباحة. تُطرح على أجزاء: لاجون فيو في أغسطس 2025، ووحدات الواجهة المائية في يونيو 2026."),
                                                             ("The choice is wide: chalets on the lagoon, floating chalets, lofts and duplexes in G Residence, beach houses, and villas up to the first row on the sea.",
                                                              "الاختيارات كثيرة: شاليهات على اللاجون، وشاليهات عائمة، ولوفت ودوبلكس في جي ريزيدنس، وبيوت شاطئية، وفيلات حتى الصف الأول على البحر.")]),
            (("Prices and payment", "الأسعار والسداد"), [("Homes at Ras El Hekma start from {seashell-rah} million pounds. You pay 5% at signing, 5% after three months, and the rest in equal instalments every three months over eight years. Handover takes 36 to 48 months. Paying in cash brings a large discount, so ask for both figures before you decide.",
                                                         "تبدأ الوحدات في رأس الحكمة من {seashell-rah} مليون جنيه. تدفع 5% عند التعاقد و5% بعد ثلاثة أشهر، والباقي أقساط متساوية كل ثلاثة أشهر على ثماني سنوات. التسليم خلال 36 إلى 48 شهراً. السداد كاش له خصم كبير، فاطلب الرقمين قبل أن تقرر.")]),
            (("Which one suits you", "أيهما يناسبك"), [("Want to use it next summer? Look at Sidi Abdelrahman. Prefer to pay over years and choose a new home from the plan? Look at Ras El Hekma.",
                                                       "تريد استخدامها الصيف القادم؟ اختر سيدي عبد الرحمن. تفضل التقسيط على سنوات ووحدة جديدة تختارها من المخطط؟ اختر رأس الحكمة.")]),
        ],
        "faq": [(("Where is Seashell?", "أين تقع سي شيل؟"), ("The first Seashell is at KM 135 in Sidi Abdelrahman. Seashell Ras El Hekma is at KM 194.", "سي شيل الأولى عند الكيلو 135 في سيدي عبد الرحمن، وسي شيل رأس الحكمة عند الكيلو 194.")),
                (("Who is the developer of Seashell?", "من هو مطور سي شيل؟"), ("G Developments, led by Mahmoud El Gammal, who also built NEWGIZA.", "جي ديفلوبمنتس برئاسة محمود الجمال، الذي بنى نيو جيزة أيضاً.")),
                (("How much is a chalet in Seashell Ras El Hekma?", "كم سعر الشاليه في سي شيل رأس الحكمة؟"), ("Homes start from {seashell-rah} million Egyptian pounds.", "تبدأ الوحدات من {seashell-rah} مليون جنيه.")),
                (("Is it paid in instalments?", "هل يوجد تقسيط؟"), ("Yes. 5% at signing, 5% after three months, and the rest over eight years.", "نعم، 5% عند التعاقد و5% بعد ثلاثة أشهر، والباقي على ثماني سنوات."))],
        "sources": [("Al Borsa", "https://alborsaanews.com/2020/12/30/1409708")],
    },
    {
        "slug": "playa", "theme": "playa", "image": "assets/img/playa/pl-hero", "projects": ["playa", "playa-rah"],
        "name": ("Playa", "بلايا"),
        "title": ("Playa North Coast: Ghazala Bay and Ras El Hekma", "بلايا الساحل الشمالي Playa: خليج غزالة ورأس الحكمة"),
        "desc": ("Playa Ghazala is open and running. Playa Ras El Hekma is new, with chalets managed by G Hotel. Locations, prices and payment for both.",
                 "بلايا غزالة تعمل بالفعل، وبلايا رأس الحكمة جديدة وبها شاليهات بإدارة جي هوتيل. الموقع والأسعار والسداد في الاثنتين."),
        "lede": ("A beach resort that is already open, and a newer one built around its lagoons.", "قرية شاطئية تعمل بالفعل، وأخرى أحدث حول اللاجونات."),
        "facts": [(("Playa Ghazala", "بلايا غزالة"), ("KM 141, Ghazala Bay", "الكيلو 141، خليج غزالة")), (("Playa Ras El Hekma", "بلايا رأس الحكمة"), ("KM 204", "الكيلو 204")),
                  (("Ghazala from", "غزالة تبدأ من"), ("{playa}M EGP", "{playa} مليون جنيه")), (("Ras El Hekma from", "رأس الحكمة تبدأ من"), ("{playa-rah}M EGP", "{playa-rah} مليون جنيه"))],
        "sections": [
            (("Playa Ghazala", "بلايا غزالة"), [("Playa Ghazala sits on 1.5 km of Ghazala Bay, between Sidi Abdelrahman and El Dabaa. At the end of 2020 Al Borsa newspaper reported that work had begun on 260 acres, with summer homes, a hotel and leisure.",
                                                "تقع بلايا غزالة على 1.5 كم من خليج غزالة، بين سيدي عبد الرحمن والضبعة. في نهاية 2020 ذكرت جريدة البورصة أن العمل بدأ على 260 فداناً تضم وحدات مصيفية وفندقاً وأنشطة ترفيهية."),
                                               ("Today the resort is running, with a cable park, a promenade, a sporting club and a gym. G Village is its newest part: terracotta chalets, duplexes and twin villas, with 10% down and six years to pay. Playa Cabins are the quickest, with handover in six months.",
                                                "القرية تعمل اليوم، وبها كيبل بارك وممشى ونادٍ رياضي وجيم. أحدث أجزائها جي فيليدج: شاليهات تراكوتا ودوبلكس وتوين فيلا بمقدم 10% وتقسيط ست سنوات. والأسرع كبائن بلايا، بتسليم خلال ستة أشهر.")]),
            (("Playa Ras El Hekma", "بلايا رأس الحكمة"), [("This one is at kilometre 204: 240 acres around more than 25 swimmable lagoons, about an hour from El Alamein airport. Phase 3 opened in April 2026 and brought the G Serviced Chalets, which G Hotel manages for their owners.",
                                                          "تقع عند الكيلو 204 على 240 فداناً حول أكثر من 25 لاجون للسباحة، على بعد ساعة من مطار العلمين. طُرحت المرحلة 3 في أبريل 2026 وجاءت بالشاليهات الفندقية التي يديرها جي هوتيل لأصحابها."),
                                                         ("You pay 5% at signing, 5% after three months, and the rest over seven years. Handover is in 48 months.",
                                                          "تدفع 5% عند التعاقد و5% بعد ثلاثة أشهر، والباقي على سبع سنوات. التسليم خلال 48 شهراً.")]),
            (("Which one suits you", "أيهما يناسبك"), [("Choose Ghazala for a resort you can visit and judge today, or for an early handover. Choose Ras El Hekma for lagoons, a longer wait, and a chalet that hotel staff look after.",
                                                       "اختر غزالة إذا أردت قرية تزورها وتحكم عليها اليوم، أو تسليماً قريباً. واختر رأس الحكمة للاجونات ولشاليه يعتني به فريق الفندق، مع انتظار أطول.")]),
        ],
        "faq": [(("Where is Playa?", "أين تقع بلايا؟"), ("Playa Ghazala is at KM 141 on Ghazala Bay. Playa Ras El Hekma is at KM 204.", "بلايا غزالة عند الكيلو 141 على خليج غزالة، وبلايا رأس الحكمة عند الكيلو 204.")),
                (("Who is the developer of Playa?", "من هو مطور بلايا؟"), ("G Developments, which also built Seashell.", "جي ديفلوبمنتس، التي بنت أيضاً سي شيل.")),
                (("What are the prices?", "ما الأسعار؟"), ("Playa Ghazala starts from {playa} million Egyptian pounds, and Playa Ras El Hekma from {playa-rah} million.", "تبدأ بلايا غزالة من {playa} مليون جنيه، وبلايا رأس الحكمة من {playa-rah} مليون."))],
        "sources": [("Al Borsa", "https://alborsaanews.com/2020/12/30/1409708")],
    },
    {
        "slug": "seashell-or-playa", "theme": "seashell-rah", "image": "assets/img/seashell-rah/sr-lagoon", "projects": ["seashell-rah", "playa-rah", "playa", "seashell"],
        "name": ("Seashell or Playa?", "سي شيل أم بلايا؟"),
        "title": ("Seashell or Playa: four North Coast resorts compared", "سي شيل أم بلايا؟ مقارنة قرى جي ديفلوبمنتس في الساحل الشمالي"),
        "desc": ("Seashell and Playa side by side: kilometre, starting price, payment plan and handover for the four G Developments resorts on the North Coast.",
                 "سي شيل وبلايا جنباً إلى جنب: الكيلو وسعر البداية ونظام السداد والتسليم لأربع قرى من جي ديفلوبمنتس في الساحل الشمالي."),
        "lede": ("Four resorts, one developer. Here is how they differ.", "أربع قرى ومطور واحد. هذا هو الفرق بينها."),
        "facts": [],
        "table": [[("Resort", "القرية"), ("Where", "الموقع"), ("From", "تبدأ من"), ("Payment", "السداد"), ("Handover", "التسليم")],
                  [("Seashell", "سي شيل"), ("KM 135", "الكيلو 135"), ("On request", "عند الطلب"), ("Cash", "كاش"), ("3 months", "3 أشهر")],
                  [("Playa Ghazala", "بلايا غزالة"), ("KM 141", "الكيلو 141"), ("{playa}M EGP", "{playa} مليون جنيه"), ("G Village: 10%, 6 years", "جي فيليدج: 10%، 6 سنوات"), ("6 to 36 months", "6 إلى 36 شهراً")],
                  [("Seashell Ras El Hekma", "سي شيل رأس الحكمة"), ("KM 194", "الكيلو 194"), ("{seashell-rah}M EGP", "{seashell-rah} مليون جنيه"), ("5% + 5%, 8 years", "5% + 5%، 8 سنوات"), ("36 to 48 months", "36 إلى 48 شهراً")],
                  [("Playa Ras El Hekma", "بلايا رأس الحكمة"), ("KM 204", "الكيلو 204"), ("{playa-rah}M EGP", "{playa-rah} مليون جنيه"), ("5% + 5%, 7 years", "5% + 5%، 7 سنوات"), ("48 months", "48 شهراً")]],
        "sections": [
            (("If you want it soon", "إذا أردتها قريباً"), [("The two older resorts are closer to Alexandria and already open. Seashell at Sidi Abdelrahman is sold out, with resale directly through the company. Playa Ghazala still has instalments, and its cabins are handed over in six months.",
                                                          "القريتان الأقدم أقرب إلى الإسكندرية وتعملان بالفعل. سي شيل سيدي عبد الرحمن مباعة بالكامل، وبها إعادة بيع مباشرة من خلال الشركة. وبلايا غزالة ما زال بها تقسيط، وكبائنها تُسلم خلال ستة أشهر.")]),
            (("If you want time to pay", "إذا أردت وقتاً للسداد"), [("Ras El Hekma is where the long plans are. Seashell gives eight years and a 1.6 km beach. Playa gives seven years and more than 25 lagoons.",
                                                                  "الخطط الطويلة في رأس الحكمة. سي شيل تعطيك ثماني سنوات وشاطئاً بطول 1.6 كم، وبلايا سبع سنوات وأكثر من 25 لاجون.")]),
            (("If you want it looked after", "إذا أردت من يعتني بها"), [("The G Serviced Chalets at Playa Ras El Hekma are managed by G Hotel. Ask what the service covers and what it costs before you sign.",
                                                                     "الشاليهات الفندقية في بلايا رأس الحكمة يديرها جي هوتيل. اسأل عما تشمله الخدمة وتكلفتها قبل التعاقد.")]),
        ],
        "faq": [(("Which is cheaper, Seashell or Playa?", "أيهما أقل سعراً، سي شيل أم بلايا؟"), ("At Ras El Hekma they start close together: Seashell from {seashell-rah} million pounds and Playa from {playa-rah} million. Playa Ghazala starts from {playa} million.", "في رأس الحكمة البداية متقاربة: سي شيل من {seashell-rah} مليون جنيه وبلايا من {playa-rah} مليون. وتبدأ بلايا غزالة من {playa} مليون.")),
                (("Are they from the same developer?", "هل المطور واحد؟"), ("Yes, all four are by G Developments.", "نعم، القرى الأربع من جي ديفلوبمنتس."))],
        "sources": [],
    },
    {
        "slug": "newgiza-or-newkairo", "theme": "newgiza", "image": "assets/img/newkairo/nk-golf-lake", "projects": ["newgiza", "artlife", "krypton", "neon-views", "urban-living"],
        "name": ("NEWGIZA or NEWKAIRO?", "نيو جيزة أم نيو كايرو؟"),
        "title": ("NEWGIZA or NEWKAIRO: which one should you buy in?", "نيو جيزة أم نيو كايرو؟ الفرق في الموقع والسعر والسداد"),
        "desc": ("One is a finished city in West Cairo, the other a new one in East Cairo. Location, golf, prices and payment compared in plain words.",
                 "الأولى مدينة قائمة في غرب القاهرة، والثانية جديدة في شرقها. مقارنة بسيطة في الموقع والجولف والأسعار والسداد."),
        "lede": ("The same idea on two sides of Cairo, at two very different ages.", "الفكرة نفسها على جانبي القاهرة، مع فرق كبير في العمر."),
        "facts": [],
        "narrow": True,
        "table": [[("", ""), ("NEWGIZA", "نيو جيزة"), ("NEWKAIRO", "نيو كايرو")],
                  [("Where", "الموقع"), ("KM 22, Cairo–Alexandria Desert Road", "الكيلو 22، طريق مصر الإسكندرية الصحراوي"), ("New Heliopolis, Cairo–Suez Road", "هليوبوليس الجديدة، طريق القاهرة السويس")],
                  [("Age", "العمر"), ("Founded in 2006, lived in", "بدأت عام 2006 ومسكونة"), ("New, released in phases", "جديدة وتُطرح على مراحل")],
                  [("Golf", "الجولف"), ("18 holes, open since 2019", "18 حفرة، مفتوح منذ 2019"), ("18 holes, in the plan", "18 حفرة، ضمن المخطط")],
                  [("Payment", "السداد"), ("Cash, or 6 years at Cypher", "كاش، أو 6 سنوات في سايفر"), ("5% + 5%, up to 8 years", "5% + 5%، حتى 8 سنوات")],
                  [("Homes from", "الوحدات من"), ("{newgiza}M EGP, cash", "{newgiza} مليون جنيه كاش"), ("{newkairo}M EGP. Krypton serviced apartments: guide price from {krypton}M", "{newkairo} مليون جنيه. شقق كريبتون الفندقية: سعر استرشادي من {krypton} مليون")]],
        "sections": [
            (("Choose NEWGIZA if", "اختر نيو جيزة إذا"), [("You live or work in the west of Cairo, you want to see the school, the hospital and the neighbours before you pay, or you want to move in soon.",
                                                          "كنت تسكن أو تعمل في غرب القاهرة، أو تريد أن ترى المدرسة والمستشفى والجيران قبل أن تدفع، أو تريد السكن قريباً.")]),
            (("Choose NEWKAIRO if", "اختر نيو كايرو إذا"), [("Your life is in the east, around New Cairo, Madinaty or Heliopolis, and you prefer a small down payment with years to pay. You accept that the city is still being built.",
                                                           "كانت حياتك في الشرق، حول القاهرة الجديدة أو مدينتي أو مصر الجديدة، وتفضل مقدماً صغيراً وسنوات للسداد، وتقبل أن المدينة ما زالت تُبنى.")]),
            (("What they share", "ما يجمعهما"), [("The same man behind both, and the same plan: most of the land left open, with golf, schools, sport and health care inside the gates.",
                                                "الرجل نفسه والفكرة نفسها: معظم الأرض مفتوحة، والجولف والمدارس والرياضة والعلاج داخل البوابات.")]),
        ],
        "faq": [(("Is NEWKAIRO by the same company as NEWGIZA?", "هل نيو كايرو من نفس شركة نيو جيزة؟"), ("Both are led by Mahmoud El Gammal. He built NEWGIZA first, and NEWKAIRO is by G Developments, the company he set up afterwards.", "الاثنتان بقيادة محمود الجمال. بنى نيو جيزة أولاً، ونيو كايرو من جي ديفلوبمنتس، الشركة التي أسسها بعدها.")),
                (("Can I buy in NEWGIZA in instalments?", "هل يوجد تقسيط في نيو جيزة؟"), ("Yes, at Cypher in Artlife: 10% down and six years to pay. Most other developer homes there are cash.", "نعم، في سايفر بآرت لايف: مقدم 10% وتقسيط ست سنوات. معظم وحدات المطور الأخرى هناك كاش."))],
        "sources": [],
    },
    {
        "slug": "instalments", "theme": "urban-living", "image": "assets/img/newkairo/nk-aerial", "projects": ["urban-living", "ivy", "seashell-rah", "golf-views"],
        "name": ("How instalments work", "كيف يعمل التقسيط"),
        "title": ("G Developments payment plans: real instalment examples", "أنظمة سداد جي ديفلوبمنتس: أمثلة حقيقية للأقساط"),
        "desc": ("What you pay at signing, after three months and every quarter on homes at NEWKAIRO, IVY and Seashell Ras El Hekma, worked out in pounds.", "كم تدفع عند التعاقد وبعد ثلاثة أشهر وكل ربع سنة في نيو كايرو وآيفي وسي شيل رأس الحكمة، بالجنيه."),
        "lede": ("The same plan in real numbers, from signing to the last payment.", "النظام نفسه بأرقام حقيقية، من التعاقد حتى آخر قسط."),
        "facts": [], "narrow": True,
        "table": [[("Lowest price", "أقل سعر"), ("Price", "السعر"), ("5%, paid twice", "5% مرتين"), ("Every 3 months", "كل 3 أشهر")],
            [("Urban Living", "أوربان ليفنج"), ("{ex-urban-price}", "{ex-urban-price}"), ("{ex-urban-1}", "{ex-urban-1}"), ("{ex-urban-each}", "{ex-urban-each}")],
            [("IVY", "آيفي"), ("{ex-ivy-price}", "{ex-ivy-price}"), ("{ex-ivy-1}", "{ex-ivy-1}"), ("{ex-ivy-each}", "{ex-ivy-each}")],
            [("Seashell Ras El Hekma", "سي شيل رأس الحكمة"), ("{ex-seashell-price}", "{ex-seashell-price}"), ("{ex-seashell-1}", "{ex-seashell-1}"), ("{ex-seashell-each}", "{ex-seashell-each}")],
            [("Golf Views", "جولف فيوز"), ("{ex-golf-price}", "{ex-golf-price}"), ("{ex-golf-1}", "{ex-golf-1}"), ("{ex-golf-each}", "{ex-golf-each}")]],
        "sections": [
            (("How to read it", "كيف تقرأ الجدول"), [("All figures are in Egyptian pounds and use the lowest price in each project. Take Urban Living: you sign with {ex-urban-1}, pay {ex-urban-2} three months later, then {ex-urban-n} equal payments of {ex-urban-each} over eight years. IVY runs for {ex-ivy-years} years, the other three for eight.", "كل الأرقام بالجنيه المصري وعلى أقل سعر في كل مشروع. مثلاً أوربان ليفنج: تدفع {ex-urban-1} عند التعاقد، و{ex-urban-2} بعد ثلاثة أشهر، ثم {ex-urban-n} قسطاً متساوياً بقيمة {ex-urban-each} على ثماني سنوات. مدة آيفي {ex-ivy-years} سنوات، والباقي ثماني سنوات.")]),
            (("Cash or instalments", "كاش أم تقسيط"), [("The instalment price is the full price. Paying in cash takes a large part off: up to 35% at Seashell Ras El Hekma and up to 30% at Golf Views, Neon Views and IVY. Ask for both figures on the same home, then compare.", "سعر التقسيط هو السعر الكامل. والسداد كاش يخصم جزءاً كبيراً: حتى 35% في سي شيل رأس الحكمة وحتى 30% في جولف فيوز ونيون فيوز وآيفي. اطلب الرقمين للوحدة نفسها ثم قارن.")]),
            (("What is not in the table", "ما لا يظهر في الجدول"), [("Maintenance is paid on top, usually once and before handover. The guide to the full cost explains it.", "مصاريف الصيانة تُدفع فوق السعر، غالباً مرة واحدة وقبل التسليم. ستجد شرحها في دليل التكلفة الكاملة.")]),
        ],
        "faq": [
            (("What is the lowest down payment?", "ما أقل مقدم؟"), ("5% at signing at NEWKAIRO, IVY, Seashell Ras El Hekma and Playa Ras El Hekma, followed by another 5% after three months.", "5% عند التعاقد في نيو كايرو وآيفي وسي شيل رأس الحكمة وبلايا رأس الحكمة، ثم 5% بعد ثلاثة أشهر.")),
            (("What is the longest plan?", "ما أطول مدة تقسيط؟"), ("Eight years, at NEWKAIRO and Seashell Ras El Hekma.", "ثماني سنوات في نيو كايرو وسي شيل رأس الحكمة.")),
        ],
        "sources": [],
    },
    {
        "slug": "full-cost", "theme": "ivy", "image": "assets/img/newkairo/nk-welcome", "projects": ["neon-views", "ivy", "playa"],
        "name": ("The full cost of a home", "التكلفة الكاملة للوحدة"),
        "title": ("What a home really costs: maintenance, finishing and fees", "التكلفة الحقيقية للوحدة: الصيانة والتشطيب والمصاريف"),
        "desc": ("The costs beyond the price of a home in Egypt: maintenance, finishing, parking, club and contract registration, with what to ask before you sign.", "المصاريف بعد سعر الوحدة: الصيانة والتشطيب والجراج والنادي وتسجيل العقد، وما تسأل عنه قبل التعاقد."),
        "lede": ("The price is the first number, not the last one.", "السعر هو أول رقم، وليس الأخير."),
        "facts": [],
        "table": [[("Cost", "البند"), ("How much", "كم"), ("When", "متى")],
            [("Maintenance", "الصيانة"), ("7% to 8% of the price for most homes", "7% إلى 8% من السعر لمعظم الوحدات"), ("Usually 6 to 12 months before handover", "غالباً قبل التسليم بـ 6 إلى 12 شهراً")],
            [("Finishing", "التشطيب"), ("Depends on the home and your taste", "حسب الوحدة وذوقك"), ("After handover, if not finished", "بعد التسليم، إن لم تكن متشطبة")],
            [("Parking and storage", "الجراج والمخزن"), ("Ask per project", "اسأل عن كل مشروع"), ("At signing or handover", "عند التعاقد أو التسليم")],
            [("Registering the contract", "تسجيل العقد"), ("Ask your lawyer", "اسأل محاميك"), ("After signing", "بعد التعاقد")]],
        "sections": [
            (("Maintenance", "الصيانة"), [("This is the one people forget. On a home at 20 million pounds, 8% is 1.6 million, paid on top of the instalments. Offices can be higher: 10% at Pixel Labs.", "هذا هو البند الذي ينساه كثيرون. لوحدة سعرها 20 مليون جنيه، 8% تساوي 1.6 مليون تُدفع فوق الأقساط. وقد تزيد في المكاتب: 10% في بيكسل لابز.")]),
            (("Finishing", "التشطيب"), [("Two homes at the same price can be far apart if one is finished and the other is not. Neon Views and Urban Living are delivered fully finished. Golf Views villas come with basic finishing, so keep a budget for the rest.", "وحدتان بالسعر نفسه قد تختلفان كثيراً إذا كانت واحدة متشطبة والأخرى لا. نيون فيوز وأوربان ليفنج تُسلم متشطبة بالكامل. أما فيلات جولف فيوز فتشطيب أساسي، فاحتفظ بميزانية للباقي.")]),
            (("Ask these before you sign", "اسأل قبل التعاقد"), [("What is the maintenance, and when is it due? What exactly is finished? Is parking included? What happens if handover is late? Get each answer in the contract.", "كم الصيانة ومتى تُستحق؟ ما الذي يشمله التشطيب بالضبط؟ هل الجراج ضمن السعر؟ ماذا يحدث إذا تأخر التسليم؟ اطلب كل إجابة مكتوبة في العقد.")]),
        ],
        "faq": [
            (("Is maintenance included in the price?", "هل الصيانة ضمن السعر؟"), ("No, it is paid on top, usually before handover.", "لا، تُدفع فوق السعر، غالباً قبل التسليم.")),
            (("Which homes are fully finished?", "ما الوحدات المتشطبة بالكامل؟"), ("Krypton, Neon Views and Urban Living at NEWKAIRO. At other projects it depends on the home, so check before you choose.", "كريبتون ونيون فيوز وأوربان ليفنج في نيو كايرو. في باقي المشروعات حسب الوحدة، فتأكد قبل الاختيار.")),
        ],
        "sources": [],
    },
    {
        "slug": "ready-or-off-plan", "theme": "playa", "image": "assets/img/newgiza/ng-aerial", "projects": ["newgiza", "playa", "seashell", "hacienda-red", "krypton"],
        "name": ("Ready or under construction?", "جاهز أم تحت الإنشاء؟"),
        "title": ("Ready home or off plan in Egypt: how to choose", "شقة جاهزة أم تحت الإنشاء: كيف تختار"),
        "desc": ("The difference between a ready home and one bought off plan: price, payment, handover and risk, with G Developments examples of both.", "الفرق بين الوحدة الجاهزة وتحت الإنشاء: السعر والسداد والتسليم والمخاطرة، مع أمثلة من مشروعات جي ديفلوبمنتس."),
        "lede": ("One you can walk into. The other you pay for slowly.", "واحدة تدخلها اليوم، والأخرى تدفع ثمنها على مهل."),
        "facts": [], "narrow": True,
        "table": [[("", ""), ("Ready or resale", "جاهز أو إعادة بيع"), ("Under construction", "تحت الإنشاء")],
            [("Payment", "السداد"), ("Mostly cash", "غالباً كاش"), ("5% or 10% down, then years", "مقدم 5% أو 10% ثم سنوات")],
            [("Moving in", "السكن"), ("Now or within months", "الآن أو خلال أشهر"), ("36 to 48 months for most", "36 إلى 48 شهراً غالباً")],
            [("Choice", "الاختيار"), ("What is on the market", "المعروض فقط"), ("Floor, view and size", "الدور والإطلالة والمساحة")],
            [("What you see", "ما تراه"), ("The real home", "الوحدة نفسها"), ("Plans and a model", "مساقط ونموذج")]],
        "sections": [
            (("Choose ready if", "اختر الجاهز إذا"), [("You need it this year, or you want to rent it out straight away. NEWGIZA is lived in. On the coast, Seashell at Sidi Abdelrahman and Hacienda Red are delivered, with homes coming up for resale.", "تحتاجها هذا العام أو تريد تأجيرها فوراً. نيو جيزة مسكونة. وفي الساحل سي شيل سيدي عبد الرحمن وهاسيندا ريد تم تسليمهما وبهما وحدات إعادة بيع.")]),
            (("Choose under construction if", "اختر تحت الإنشاء إذا"), [("You would rather spread the cost and pick the exact home. NEWKAIRO and IVY start with 5% down. Remember that prices, views and dates are promises until they are in your contract.", "تفضل توزيع التكلفة واختيار الوحدة بالضبط. نيو كايرو وآيفي تبدآن بمقدم 5%. وتذكر أن الأسعار والإطلالات والمواعيد وعود حتى تُكتب في عقدك.")]),
            (("There is a middle way", "وهناك حل وسط"), [("Some homes are nearly done. Playa Ghazala has cabins handed over in six months, on a resort that already runs.", "بعض الوحدات شبه منتهية. في بلايا غزالة كبائن تُسلم خلال ستة أشهر داخل قرية تعمل بالفعل.")]),
        ],
        "faq": [
            (("Is off plan cheaper?", "هل تحت الإنشاء أرخص؟"), ("Often the first payment is smaller, but compare the full price, the cash price and the wait.", "غالباً الدفعة الأولى أقل، لكن قارن السعر الكامل وسعر الكاش ومدة الانتظار.")),
            (("What is an EOI?", "ما معنى EOI؟"), ("An expression of interest: a cheque that holds your place before a launch. At Krypton, EOIs are open for Blocks 3 and 4. Ask how the cheque is returned if you change your mind.", "إبداء رغبة: شيك يحجز دورك قبل الطرح. في كريبتون الباب مفتوح لبلوك 3 و4. اسأل كيف يُرد الشيك إذا غيرت رأيك.")),
        ],
        "sources": [],
    },
    {
        "slug": "news", "theme": "krypton", "image": "assets/img/ivy/ivy-lake-onsite", "projects": ["ivy", "krypton", "seashell-rah", "playa-rah"],
        "name": ("What is new", "آخر الأخبار"),
        "title": ("G Developments news: launches and releases", "أخبار جي ديفلوبمنتس: آخر الطروحات"),
        "desc": ("The latest from G Developments, newest first: IVY Lakes, Krypton Blocks 3 and 4, Seashell Waterfront and Playa Ras El Hekma.", "أحدث أخبار جي ديفلوبمنتس: آيفي ليكس وكريبتون بلوك 3 و4 وواجهة سي شيل المائية وبلايا رأس الحكمة."),
        "lede": ("Launches and releases, newest first.", "الطروحات من الأحدث إلى الأقدم."),
        "facts": [],
        "sections": [
            (("20 January 2027: IVY Lakes", "20 يناير 2027: آيفي ليكس"), [("A new phase of IVY in New Zayed opens with twinhouses and standalone villas, on plans of up to eight years.", "مرحلة جديدة من آيفي في نيو زايد: توين هاوس وفيلات مستقلة، بتقسيط حتى ثماني سنوات.")]),
            (("Open now: Krypton Blocks 3 and 4", "مفتوح الآن: كريبتون بلوك 3 و4"), [("EOIs are being taken for the next two blocks of serviced homes above The Boulevard at NEWKAIRO.", "باب إبداء الرغبة مفتوح للبلوكين التاليين من الشقق الفندقية فوق البوليفارد في نيو كايرو.")]),
            (("June 2026: Seashell Waterfront", "يونيو 2026: واجهة سي شيل المائية"), [("Waterfront homes were released at Seashell Ras El Hekma.", "طُرحت وحدات الواجهة المائية في سي شيل رأس الحكمة.")]),
            (("April 2026: Playa Ras El Hekma, Phase 3", "أبريل 2026: بلايا رأس الحكمة، المرحلة 3"), [("The third phase brought the G Serviced Chalets, managed by G Hotel.", "المرحلة الثالثة هي الشاليهات الفندقية بإدارة جي هوتيل.")]),
            (("August 2025: Lagoon View", "أغسطس 2025: لاجون فيو"), [("Lagoon View chalets and the G Residence lofts and duplexes came to Seashell Ras El Hekma.", "طُرحت شاليهات لاجون فيو ولوفت ودوبلكس جي ريزيدنس في سي شيل رأس الحكمة.")]),
        ],
        "faq": [(("How do I hear about a launch first?", "كيف أعرف الطرح أولاً؟"), ("Register your interest on the home page, or send a message on WhatsApp.", "سجّل اهتمامك في الصفحة الرئيسية أو أرسل رسالة على واتساب."))],
        "sources": [("G Developments, New Cairo", "https://www.pc-thegdevelopments.com/")],
    },
]

GUIDES = [_fill(g) for g in GUIDES]
