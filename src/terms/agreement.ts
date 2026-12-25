// Each clause has one number across languages. Keep personal data consent separate.
export type Language = 'ru' | 'kk' | 'en';
export const email = 'ozimizgo.support@gmail.com';
export const revision = '2026-12-26';

const text = (ru: string, kk: string, en: string) => ({ ru, kk, en });

export const ui = {
  contents: text('Содержание', 'Мазмұны', 'Contents'),
  edition: text('Редакция от', 'Нұсқа күні', 'Version dated'),
  print: text('Печать / PDF', 'Басып шығару / PDF', 'Print / PDF'),
  home: text('На главную', 'Басты бетке', 'Home'),
  language: text('Язык соглашения', 'Келісім тілі', 'Agreement language'),
  top: text('К началу', 'Басына оралу', 'Back to top'),
  contacts: text('Контакты', 'Байланыс', 'Contact'),
  intro: text(
    'Как работать с документами в OzimizGO, кому доступны ваши файлы и как защитить свои права.',
    'Бұл келісім OzimizGO-да құжаттармен жұмыс істеу тәртібін, файлдарыңызды кім көре алатынын және өз құқықтарыңызды қалай қорғауға болатынын түсіндіреді.',
    'How to work with documents in OzimizGO, who can access your files and how to protect your rights.',
  ),
  laws: text(
    'Законодательство РК в ИПС «Әділет»',
    '«Әділет» жүйесіндегі ҚР заңнамасы',
    'Kazakhstan legislation on Adilet (in Russian)',
  ),
};

export const laws = [
  {
    id: 'K940001000_',
    name: text(
      'Гражданский кодекс (Общая часть)',
      'Азаматтық кодекс (Жалпы бөлім)',
      'Civil Code (General Part)',
    ),
  },
  {
    id: 'Z100000274_',
    name: text(
      'О защите прав потребителей',
      'Тұтынушылардың құқықтарын қорғау туралы',
      'Consumer Protection',
    ),
  },
  {
    id: 'Z1300000094',
    name: text(
      'О персональных данных и их защите',
      'Дербес деректер және оларды қорғау туралы',
      'Personal Data and Their Protection',
    ),
  },
  { id: 'K2600000255', name: text('Цифровой кодекс', 'Цифрлық кодекс', 'Digital Code') },
  {
    id: 'Z2500000230',
    name: text('Об искусственном интеллекте', 'Жасанды интеллект туралы', 'Artificial Intelligence'),
  },
];

export const sections = [
  {
    id: 'agreement',
    title: text('Стороны и предмет соглашения', 'Тараптар және келісімнің мәні', 'Parties and scope'),
    clauses: [
      text(
        'Настоящее соглашение регулирует отношения между владельцем сайта ozimizgo.lovable.app (далее — Администрация) и вами как пользователем сервиса OzimizGO. Администрация предоставляет доступ к инструментам работы с документами на условиях настоящего соглашения.',
        'Осы келісім ozimizgo.lovable.app сайтының иесі (бұдан әрі — Әкімшілік) мен OzimizGO сервисін пайдаланушы ретіндегі сіздің араңыздағы қатынастарды реттейді. Әкімшілік осы келісімнің талаптарына сай құжаттармен жұмыс істеуге арналған құралдарды ұсынады.',
        'This agreement governs the relationship between the owner of ozimizgo.lovable.app (the Operator) and you as a user of OzimizGO. The Operator makes document tools available under the terms of this agreement.',
      ),
      text(
        'Условия относятся и к получателям ссылок, которые подписывают документы или передают файлы без регистрации. Если вы действуете от имени клиента или организации, убедитесь, что у вас есть полномочия на конкретное действие.',
        'Талаптар сілтеме арқылы тіркелмей құжатқа қол қоятын немесе файл жіберетін адамдарға да қолданылады. Клиенттің не ұйымның атынан әрекет етсеңіз, нақты әрекетті жасауға өкілеттігіңіз бар екеніне көз жеткізіңіз.',
        'These terms also cover recipients who sign or send files by link without registering. If you act for a client or an organisation, make sure you have authority for the specific action.',
      ),
      text(
        'Ознакомьтесь с условиями до регистрации, подписания или отправки файлов. Завершая регистрацию, подтверждая отправку или подписание после ознакомления с условиями, вы их принимаете. Просмотр страницы сам по себе не означает согласия. Если условия вам не подходят, не подтверждайте действие.',
        'Тіркелмей, қол қоймай немесе файл жібермей тұрып талаптарды оқыңыз. Талаптармен танысқаннан кейін тіркелуді аяқтасаңыз, файл жіберуді немесе қол қоюды растасаңыз, осы талаптарды қабылдайсыз. Бетті ашудың өзі келісім бергеніңізді білдірмейді. Келіспесеңіз, әрекетті растамаңыз.',
        'Read these terms before registering, signing or sending files. Completing registration or confirming a submission or signature after reviewing the terms means you accept them. Viewing the page alone does not signify acceptance. If you disagree, do not confirm the action.',
      ),
    ],
  },
  {
    id: 'services',
    title: text('Возможности сервиса', 'Сервис мүмкіндіктері', 'What the service does'),
    clauses: [
      text(
        'В OzimizGO можно редактировать документы, запрашивать подписи, готовить возражения на исполнительные надписи, заявления по кредитам и алиментам, пользоваться ИИ и предварительно оценивать условия банкротства. Набор инструментов зависит от прав вашей учётной записи.',
        'OzimizGO-да құжаттарды өңдеуге, қол қоюға жіберуге, атқарушылық жазбаға қарсылық, кредит пен алимент бойынша өтініштер дайындауға, жасанды интеллектіні пайдалануға және банкроттық талаптарына сәйкестікті алдын ала бағалауға болады. Қолжетімді мүмкіндіктер сізге берілген рұқсатқа байланысты.',
        'Depending on your access, you can edit documents, request signatures, draft objections to notarial writs of execution and applications concerning loans or child support, use AI and check preliminary bankruptcy eligibility.',
      ),
      text(
        'Создание, скачивание или подписание файла не означает его подачи в суд, нотариусу, кредитору или государственному органу и не приостанавливает сроки. Проверьте адресата, форму, приложения и срок подачи. Отправьте документ надлежащим способом и сохраните подтверждение.',
        'Файл жасау, жүктеп алу немесе оған қол қою құжаттың сотқа, нотариусқа, кредиторға не мемлекеттік органға тапсырылғанын білдірмейді және мерзімдердің өтуін тоқтатпайды. Адресатты, құжат нысанын, қосымшаларды және тапсыру мерзімін тексеріңіз. Құжатты тиісті тәртіппен жолдап, жібергеніңізді растайтын дәлелді сақтаңыз.',
        'Creating, downloading or signing a file does not file it with a court, notary, creditor or public authority or pause a deadline. Check the addressee, form, enclosures and deadline. Submit through the appropriate channel and keep proof.',
      ),
      text(
        'Сервис не представляет вас в суде и не принимает решения о взыскании, списании долга или банкротстве. Оценка зависит от полноты исходных данных. При переходе в реестр должников или на другой внешний ресурс действуют правила соответствующего сайта.',
        'Сервис сотта сіздің атыңыздан өкілдік етпейді және берешекті өндіріп алу, есептен шығару немесе банкроттық туралы шешім қабылдамайды. Бағалау бастапқы мәліметтердің толықтығына байланысты. Борышкерлер тізіліміне немесе басқа сайтқа өткенде сол сайттың қағидалары қолданылады.',
        'The service does not represent you in court or decide debt recovery, discharge or bankruptcy. Assessments depend on the information provided. External sites, including the debtors register, have their own rules.',
      ),
    ],
  },
  {
    id: 'access',
    title: text('Аккаунт и доступ', 'Аккаунт және қолжетімділік', 'Account and access'),
    clauses: [
      text(
        'Указывайте достоверные сведения, храните пароль, коды и приглашения в тайне. При подозрении на чужой вход смените пароль и сообщите в поддержку. На общем устройстве выйдите из аккаунта и удалите сохранённые копии и образцы подписей.',
        'Дұрыс мәлімет беріңіз. Құпиясөзді, кодтарды және шақыруларды ешкімге бермеңіз. Аккаунтыңызға басқа адам кірді деп күдіктенсеңіз, құпиясөзді өзгертіп, қолдау қызметіне хабарлаңыз. Ортақ құрылғыда аккаунттан шығып, сақталған көшірмелер мен қолтаңба үлгілерін өшіріңіз.',
        'Provide accurate information and protect passwords, codes and invitations. If you suspect unauthorised access, change your password and contact support. On shared devices, sign out and clear saved copies and signatures.',
      ),
      text(
        'Для отдельных функций могут действовать суточные лимиты. Администрация может ограничить доступ на время технических работ, при угрозе безопасности, нарушении условий или по требованию закона. При серьёзном или повторном нарушении возможна бессрочная блокировка. Вы вправе запросить причину, пересмотр ограничения и доступ к своим материалам через поддержку.',
        'Кейбір қызметтерді тәулігіне пайдалану саны шектелуі мүмкін. Техникалық жұмыс кезінде, қауіпсіздікке қатер төнсе, талаптар бұзылса немесе заң талап етсе, Әкімшілік қолжетімділікті шектей алады. Талаптар өрескел не қайталап бұзылса, аккаунт мерзімсіз бұғатталуы мүмкін. Қолдау қызметінен себебін түсіндіруді, шектеуді қайта қарауды және өз материалдарыңызға қол жеткізуді сұрай аласыз.',
        'Daily limits may apply to particular tools. The Operator may restrict access for maintenance, security threats, violations of these terms or as required by law. Serious or repeated violations may result in an indefinite block. You can ask support for reasons, a review and access to your materials.',
      ),
      text(
        'Само принятие соглашения не создаёт обязанности платить. Если предлагается платная услуга, её цена и условия оплаты должны быть согласованы с вами до заказа. Законные права на возврат средств сохраняются.',
        'Келісімді қабылдаудың өзі ақы төлеуге міндеттемейді. Ақылы қызмет ұсынылса, бағасы мен төлем шарттары тапсырысқа дейін сізбен келісілуге тиіс. Ақшаны қайтаруға қатысты заңда көзделген құқықтарыңыз сақталады.',
        'Accepting this agreement alone creates no payment obligation. If a paid service is offered, you must agree to its price and payment terms before ordering. Statutory refund rights are preserved.',
      ),
    ],
  },
  {
    id: 'documents',
    title: text('Документы и права на них', 'Құжаттар және оларға құқықтар', 'Documents and rights'),
    clauses: [
      text(
        'Загружайте только те материалы, с которыми вы вправе работать. Перед передачей чужих данных, кредитных отчётов или материалов дела проверьте законное основание, получите необходимые согласия и соблюдайте профессиональную, в том числе адвокатскую, тайну. Скройте лишние идентификаторы и реквизиты.',
        'Тек пайдалануға құқығыңыз бар материалдарды жүктеңіз. Өзге адамның деректерін, кредиттік есептерін немесе іс материалдарын бермес бұрын заңды негізді тексеріңіз, қажетті келісімдерді алыңыз және кәсіптік құпияны, соның ішінде адвокаттық құпияны сақтаңыз. Артық сәйкестендіру деректері мен деректемелерді жасырыңыз.',
        'Upload only material you are entitled to use. Before sharing another person’s data, credit reports or case files, check the legal basis, obtain required consents and observe professional duties, including lawyer confidentiality. Redact unnecessary identifiers and account details.',
      ),
      text(
        'Права на ваши материалы остаются у их правообладателей. Вы разрешаете обрабатывать, копировать, преобразовывать и передавать материалы выбранному получателю в объёме, необходимом для запрошенной операции. Это разрешение не заменяет согласия субъекта персональных данных.',
        'Материалдарға құқықтар тиісті құқық иелерінде қалады. Сіз сұратқан әрекетті орындау үшін қажет көлемде материалдарды өңдеуге, көшіруге, түрлендіруге және өзіңіз таңдаған алушыға беруге рұқсат етесіз. Бұл рұқсат дербес деректер субъектісінің келісімін алмастырмайды.',
        'Rights in your materials remain with their holders. You allow processing, copying, conversion and delivery to your selected recipient only as needed for the requested operation. This permission does not substitute for the data subject’s consent.',
      ),
      text(
        'Запрещены подделка документов или подписей, выдача себя за другое лицо, попытки получить чужие данные, обойти ограничения или нарушить работу сайта. Права на программу, оформление и обозначения сервиса сохраняются за их правообладателями.',
        'Құжатты не қолтаңбаны қолдан жасауға, өзіңізді басқа адам ретінде таныстыруға, өзгенің деректерін заңсыз алуға, шектеулерді айналып өтуге немесе сайт жұмысына кедергі келтіруге тыйым салынады. Бағдарламаға, дизайнға және сервис белгілеріне құқықтар тиісті құқық иелерінде қалады.',
        'Do not forge documents or signatures, impersonate anyone, seek unauthorised access to others’ data, bypass restrictions or disrupt the site. Rights in the software, design and branding remain with their respective holders.',
      ),
    ],
  },
  {
    id: 'signing',
    title: text('Подписание по ссылке', 'Сілтеме арқылы қол қою', 'Signing by link'),
    clauses: [
      text(
        'По действующей ссылке можно открыть документ без входа в аккаунт. Доступ может получить любой, у кого есть ссылка. Отправитель проверяет адресата и передаёт ссылку лично ему. При утечке прекратите использование ссылки и сообщите отправителю и поддержке.',
        'Жарамды сілтеме арқылы құжатты аккаунтқа кірмей ашуға болады. Сілтеме қолына түскен кез келген адам құжатқа қол жеткізуі мүмкін. Жіберуші алушыны тексеріп, сілтемені тікелей соған жібереді. Сілтеме бөгде адамға тараса, оны пайдалануды тоқтатып, жіберушіге және қолдау қызметіне хабарлаңыз.',
        'An active link can open a document without signing in. Anyone who obtains it may gain access. Senders must verify the recipient and share the link privately. If it leaks, stop using it and notify the sender and support.',
      ),
      text(
        'До подтверждения проверьте все страницы, место подписи и полномочия подписанта. При отправке изображение подписи добавляется в PDF. Итоговый файл сохраняется и становится доступен отправителю. Если вы не согласны с текстом или получили ссылку по ошибке, не подписывайте документ.',
        'Растамас бұрын барлық бетті, қол қойылатын орынды және қол қоюшының өкілеттігін тексеріңіз. Жіберген кезде қолтаңба кескіні PDF файлына қосылады. Дайын файл сақталып, жіберушіге қолжетімді болады. Мәтінмен келіспесеңіз немесе сілтеме қате келсе, қол қоймаңыз.',
        'Before confirming, check every page, signature placement and authority to sign. On submission the signature image is added to the PDF. The resulting file is saved and made available to the sender. Do not sign if you disagree with the text or received the link in error.',
      ),
      text(
        'Изображение подписи не является электронной цифровой подписью (ЭЦП). Сама ссылка не удостоверяет личность. Юридическое значение документа зависит от требований закона, формы сделки, договорённостей сторон и доказательств. Если требуется ЭЦП, нотариальное удостоверение или иная специальная форма, соблюдайте эти требования отдельно.',
        'Қолтаңба кескіні электрондық цифрлық қолтаңба (ЭЦҚ) болып саналмайды. Сілтеменің өзі адамның жеке басын куәландырмайды. Құжаттың заңдық күші заң талаптарына, мәміле нысанына, тараптардың келісіміне және дәлелдемелерге байланысты. ЭЦҚ, нотариаттық куәландыру немесе өзге арнайы нысан қажет болса, сол талаптарды бөлек орындаңыз.',
        'A signature image is not an electronic digital signature (EDS). A link alone does not verify identity. Legal effect depends on applicable law, formalities, the parties’ agreement and evidence. Meet any requirements for an EDS, notarisation or other special form separately.',
      ),
    ],
  },
  {
    id: 'ai',
    title: text('ИИ и распознавание текста', 'ЖИ және мәтінді тану', 'AI and text recognition'),
    clauses: [
      text(
        'Вы сами решаете, использовать ли ИИ. Для анализа и распознавания текста запросы, фрагменты документов, фотографии и сканы могут передаваться во внешние системы, в том числе Lovable AI (Google Gemini). Обработка скана может начаться уже при добавлении файла. Если вы не хотите такой обработки, не добавляйте материалы в эти инструменты и не отправляйте запрос.',
        'ЖИ қолдану туралы шешімді өзіңіз қабылдайсыз. Талдау және мәтінді тану үшін сұраулар, құжат үзінділері, фотолар мен скандар сыртқы жүйелерге, соның ішінде Lovable AI (Google Gemini) қызметіне жіберілуі мүмкін. Сканды өңдеу файлды қосқан сәтте басталуы мүмкін. Мұндай өңдеуді қаламасаңыз, осы құралдарға материал қоспаңыз және сұрау жібермеңіз.',
        'Use of AI is optional. Prompts, document excerpts, photos and scans may be sent to external systems including Lovable AI (Google Gemini) for analysis or text recognition. Scan processing may begin when you attach a file. To opt out, do not attach material to these tools or send a request.',
      ),
      text(
        'ИИ формирует ответ на основе переданных сведений и может ошибиться в суммах, датах, фактах или ссылках на закон. Сверьте результат с оригиналом и действующей редакцией нормативного акта. При риске утраты права или пропуска срока обратитесь к квалифицированному юристу. Ответ ИИ не гарантирует исход дела.',
        'ЖИ жауапты берілген мәліметтер негізінде құрастырады. Ол сомаларды, күндерді, фактілерді не заңға сілтемелерді қате көрсетуі мүмкін. Нәтижені түпнұсқамен және нормативтік актінің қолданыстағы редакциясымен салыстырыңыз. Құқығыңыздан айырылу немесе мерзімді өткізіп алу қаупі болса, білікті заңгерге жүгініңіз. ЖИ жауабы істің нәтижесіне кепілдік бермейді.',
        'AI generates answers from the information supplied. Amounts, dates, facts and legal references may be wrong. Check the original and the current law. Consult a qualified lawyer if you risk losing a right or missing a deadline. AI cannot guarantee an outcome.',
      ),
      text(
        'Если результат ИИ затрагивает ваши права или законные интересы, вы можете запросить разъяснение результата и сведения об использованных данных, порядке и последствиях обработки, а также заявить возражение против автоматизированной обработки. Напишите в поддержку, укажите функцию, примерную дату и спорный вывод. Информация предоставляется с учётом требований закона и охраняемой тайны.',
        'ЖИ нәтижесі құқықтарыңызға немесе заңды мүдделеріңізге әсер етсе, нәтижені түсіндіруді, пайдаланылған деректер, өңдеу тәртібі мен салдары туралы ақпарат беруді сұрай аласыз. Автоматтандырылған өңдеуге қарсылық білдіруге де құқығыңыз бар. Қолдау қызметіне қай құралды қашан қолданғаныңызды және қай тұжырыммен келіспейтініңізді жазыңыз. Ақпарат заң талаптары мен заңмен қорғалатын құпия ескеріле отырып беріледі.',
        'If an AI result affects your rights or legitimate interests, you may request an explanation, information about the data used, the process and its consequences, and object to automated processing. Tell support which tool you used, the approximate date and the disputed conclusion. Disclosure is subject to legal and confidentiality requirements.',
      ),
    ],
  },
  {
    id: 'data',
    title: text('Персональные данные', 'Дербес деректер', 'Personal data'),
    clauses: [
      text(
        'Для регистрации и управления доступом используются сведения профиля и электронной почты. Для выполнения ваших запросов могут обрабатываться текст и файлы, данные сторон, ИИН, сведения о задолженности и образцы подписей. Для защиты аккаунтов и учёта операций могут фиксироваться IP-адрес, сведения о браузере, время и статус действия.',
        'Тіркелу және қолжетімділікті басқару үшін профиль мәліметтері мен электрондық пошта мекенжайы пайдаланылады. Сұрауыңызды орындау кезінде мәтін мен файлдар, тараптар туралы деректер, ЖСН, қарыз туралы мәліметтер және қолтаңба үлгілері өңделуі мүмкін. Аккаунттарды қорғау және әрекеттерді есепке алу үшін IP-мекенжай, браузер туралы ақпарат, әрекеттің уақыты мен мәртебесі тіркелуі мүмкін.',
        'Profile and email details are used for registration and access control. Processing your requests may involve text, files, party details, individual identification numbers, debts and signature samples. IP address, browser information, time and action status may be logged for security and usage records.',
      ),
      text(
        'Для работы сервиса могут привлекаться поставщики облачного хранения, авторизации и ИИ. При отправке материалов специалисту по ссылке они становятся доступны этому специалисту. До отправки проверьте, кто дал вам ссылку и для какой цели запрошены документы.',
        'Сервис жұмысына бұлтта сақтау, жүйеге кіру және ЖИ қызметтерін ұсынатын ұйымдар тартылуы мүмкін. Материалдарды маманға сілтеме арқылы жіберсеңіз, олар сол маманға қолжетімді болады. Жібермес бұрын сілтемені кім бергенін және құжаттарды қандай мақсатпен сұратқанын тексеріңіз.',
        'Cloud storage, authentication and AI providers may be involved. Documents sent to a specialist by link become available to that specialist. Verify the source of the link and the purpose of the request before sending files.',
      ),
      text(
        'Сбор, обработка, передача третьим лицам и трансграничная передача допустимы только при наличии законного основания и соблюдении требований законодательства Республики Казахстан. Если для обработки необходимо согласие, его следует получить отдельно до начала обработки способом, позволяющим подтвердить его получение. Соглашение само по себе не даёт разрешения на такие действия или на открытую публикацию данных.',
        'Деректерді жинауға, өңдеуге, үшінші тұлғаларға және шетелге беруге заңды негіз болғанда және Қазақстан Республикасы заңнамасының талаптары сақталғанда ғана жол беріледі. Деректерді өңдеуге келісім қажет болса, оны өңдеу басталғанға дейін бөлек, келісімнің алынғанын растауға болатын тәсілмен алу керек. Осы келісімнің өзі мұндай әрекеттерге немесе деректерді ашық жариялауға рұқсат бермейді.',
        'Collection, processing, third-party disclosure and cross-border transfers require a lawful basis and compliance with Kazakhstan law. Where consent is required, it must be obtained separately before processing in a way that can be verified. This agreement alone does not authorise such actions or public disclosure.',
      ),
    ],
  },
  {
    id: 'storage',
    title: text('Хранение и удаление', 'Сақтау және жою', 'Storage and deletion'),
    clauses: [
      text(
        'Часть действий выполняется в браузере. Имя и сохранённая подпись могут остаться на устройстве. История, сохранённые дела, документы для подписания и подписанные PDF могут храниться на сервере. Закрытие вкладки, выход из аккаунта или скачивание результата не удаляет эти данные автоматически.',
        'Кейбір әрекеттер браузерде орындалады. Атыңыз бен сақталған қолтаңбаңыз құрылғыда қалуы мүмкін. Әрекеттер тарихы, сақталған істер, қол қоюға жіберілген құжаттар мен қол қойылған PDF файлдары серверде сақталуы мүмкін. Бетті жабу, аккаунттан шығу немесе нәтижені жүктеп алу бұл деректерді автоматты түрде жоймайды.',
        'Some actions run in the browser. Your name and saved signature may remain on the device. History, saved cases, signature requests and signed PDFs may remain on the server. Closing a tab, signing out or downloading a result does not automatically delete this data.',
      ),
      text(
        'Администрация обязана принимать меры защиты данных. Срок хранения персональных данных ограничен достижением цели сбора и обработки, если закон не предусматривает иное. Не храните единственный экземпляр важного документа в сервисе. Удаление файла из сервиса не удаляет копии, уже полученные адресатами.',
        'Әкімшілік деректерді қорғау шараларын қабылдауға міндетті. Заңда өзгеше көзделмесе, дербес деректер жинау және өңдеу мақсатына қол жеткізілгенге дейін сақталады. Маңызды құжаттың жалғыз данасын сервисте қалдырмаңыз. Файлды сервистен жою алушылардың қолындағы көшірмелерді өшірмейді.',
        'The Operator must take measures to protect data. Personal data may be retained only until the purpose of collection and processing has been met, unless otherwise provided by law. Keep your own copies of important documents. Removing a file from the service does not erase copies already received by others.',
      ),
      text(
        'Через поддержку можно запросить сведения о своих данных и их обработке, исправление, блокирование или уничтожение данных при наличии законных оснований, а также отозвать согласие в допустимых законом пределах. Для защиты информации может потребоваться подтверждение личности или полномочий. Отзыв может сделать связанную функцию недоступной.',
        'Қолдау қызметінен өз деректеріңіз бен олардың өңделуі туралы мәлімет сұрай аласыз. Заңды негіздер болса, деректерді түзетуді, бұғаттауды немесе жоюды талап етіп, заң рұқсат еткен шекте келісіміңізді кері қайтарып ала аласыз. Деректерді қорғау үшін жеке басыңызды немесе өкілеттігіңізді растау қажет болуы мүмкін. Келісімді кері қайтарсаңыз, тиісті қызмет қолжетімсіз болуы мүмкін.',
        'Contact support to request information about your data and its processing, correction, blocking or destruction on legal grounds, or to withdraw consent to the extent permitted by law. We may need to verify identity or authority. Withdrawal may prevent use of the associated tool.',
      ),
    ],
  },
  {
    id: 'liability',
    title: text('Ответственность сторон', 'Тараптардың жауапкершілігі', 'Responsibilities'),
    clauses: [
      text(
        'Администрация отвечает за исполнение своих обязательств, включая защиту информации и устранение нарушений в пределах своей компетенции. Пользователь отвечает за законность своих действий, достоверность переданных сведений и наличие полномочий. Основания и размер ответственности каждой стороны определяются законодательством Республики Казахстан.',
        'Әкімшілік өз міндеттерін орындауға, оның ішінде ақпаратты қорғауға және өз құзыреті шегінде бұзушылықтарды жоюға жауап береді. Пайдаланушы өз әрекеттерінің заңдылығына, берген мәліметтерінің дұрыстығына және өкілеттігінің болуына жауап береді. Әр тараптың жауапкершілік негіздері мен мөлшері Қазақстан Республикасының заңнамасымен айқындалады.',
        'The Operator is responsible for its obligations, including protecting information and remedying violations within its control. You are responsible for lawful conduct, accurate information and proper authority. Kazakhstan law governs the grounds and extent of each party’s liability.',
      ),
      text(
        'Условия о проверке документов, возможных ошибках и технических перерывах не исключают установленную законом ответственность Администрации и не ограничивают обязательные права потребителя, в том числе право требовать возмещения вреда.',
        'Құжаттарды тексеру, ықтимал қателер мен техникалық үзілістер туралы талаптар Әкімшілікті заңда белгіленген жауапкершіліктен босатпайды және тұтынушының заңмен кепілдендірілген құқықтарын, соның ішінде зиянды өтеуді талап ету құқығын шектемейді.',
        'Warnings about document checks, possible errors and interruptions do not exclude statutory liability of the Operator or limit mandatory consumer rights, including the right to seek compensation.',
      ),
    ],
  },
  {
    id: 'changes',
    title: text('Изменения и прекращение', 'Өзгерту және тоқтату', 'Changes and termination'),
    clauses: [
      text(
        'Обновлённая редакция размещается на этой странице с датой изменения. О существенных изменениях Администрация обязана сообщить до их применения. Если закон или соглашение сторон требует согласия с изменениями, они применяются после его получения. Новая редакция не отменяет ранее возникшие права.',
        'Жаңартылған нұсқа өзгертілген күнімен бірге осы бетте жарияланады. Әкімшілік елеулі өзгерістер туралы оларды қолданғанға дейін пайдаланушыға хабарлауға міндетті. Заң немесе тараптардың келісімі бойынша өзгерістерге келісім қажет болса, олар келісім алынғаннан кейін қолданылады. Жаңа нұсқа бұрын туындаған құқықтарды жоймайды.',
        'Revisions are posted here with their date. Material changes must be communicated before they apply. Where the law or the parties’ agreement requires consent, changes take effect after consent is obtained. Revisions do not cancel accrued rights.',
      ),
      text(
        'Вы можете прекратить пользоваться сервисом и обратиться за закрытием аккаунта. Заранее сохраните необходимые документы. Прекращение использования не отменяет уже совершённые действия, возникшие обязательства и предусмотренные законом требования к хранению данных.',
        'Сервисті пайдалануды тоқтатып, аккаунтты жабу үшін өтініш бере аласыз. Қажетті құжаттарды алдын ала сақтап алыңыз. Пайдалануды тоқтату бұрын жасалған әрекеттерді, туындаған міндеттемелерді және деректерді сақтау жөніндегі заң талаптарын жоймайды.',
        'You may stop using the service and ask to close your account. Save any documents you need first. Stopping use does not undo completed actions, accrued obligations or statutory retention duties.',
      ),
    ],
  },
  {
    id: 'claims',
    title: text('Претензии и споры', 'Наразылықтар мен даулар', 'Complaints and disputes'),
    clauses: [
      text(
        'Применяется законодательство Республики Казахстан. Вы можете направить претензию по электронной почте, указанной ниже, или другим предусмотренным законом способом. Опишите обстоятельства, укажите требование и способ получения ответа. Приложите только необходимые подтверждения.',
        'Қазақстан Республикасының заңнамасы қолданылады. Наразылықты төменде көрсетілген электрондық поштаға немесе заңда көзделген өзге тәсілмен жолдай аласыз. Мән-жайды, талабыңызды және жауап алу тәсілін көрсетіңіз. Қажетті дәлелдерді ғана тіркеңіз.',
        'Kazakhstan law applies. You can submit a complaint by email below or by any other legally permitted method. Describe the circumstances, the remedy requested and how you wish to receive a reply. Include only necessary evidence.',
      ),
      text(
        'Если применяется Закон РК «О защите прав потребителей» и исполнитель не согласен с требованиями потребителя, он обязан в течение десяти календарных дней со дня получения претензии дать обоснованный письменный ответ и приложить копии подтверждающих документов. Для иных обращений действуют применимые к ним сроки.',
        'ҚР «Тұтынушылардың құқықтарын қорғау туралы» Заңы қолданылса және орындаушы тұтынушының талаптарымен келіспесе, ол наразылықты алған күннен бастап күнтізбелік он күн ішінде негізделген жазбаша жауап беріп, растайтын құжаттардың көшірмелерін қоса ұсынуға міндетті. Өзге өтініштерге тиісті мерзімдер қолданылады.',
        'Where Kazakhstan’s consumer protection law applies and the provider disputes a consumer’s demands, it must give a reasoned written reply with copies of supporting documents within ten calendar days of receiving the complaint. Other requests are subject to their applicable time limits.',
      ),
      text(
        'За вами сохраняется право обратиться в уполномоченный орган или суд в порядке, установленном законом. Переписка с поддержкой сама по себе не приостанавливает процессуальные сроки.',
        'Заңда белгіленген тәртіппен уәкілетті органға немесе сотқа жүгіну құқығыңыз сақталады. Қолдау қызметімен хат алмасудың өзі процестік мерзімдердің өтуін тоқтатпайды.',
        'You retain the right to contact the competent authority or a court as provided by law. Correspondence with support does not in itself suspend procedural deadlines.',
      ),
    ],
  },
  {
    id: 'contact',
    title: text('Контактная информация', 'Байланыс ақпараты', 'Contact information'),
    clauses: [
      text(
        'По вопросам работы OzimizGO, доступа к аккаунту, персональных данных и результатов ИИ, а также для подачи претензий обращайтесь в поддержку OzimizGO.',
        'OzimizGO жұмысы, аккаунтқа кіру, дербес деректер және ЖИ нәтижелері туралы сұрақтар мен наразылықтарды OzimizGO қолдау қызметіне жолдаңыз.',
        'Contact OzimizGO support about the service, account access, personal data, AI results or complaints.',
      ),
      text(
        'Для первого обращения достаточно описания вопроса и обратного адреса. Не отправляйте пароли, коды подтверждения, закрытые ключи ЭЦП, полный ИИН или неотредактированные копии документов.',
        'Алғашқы хатта мәселені сипаттап, жауап алатын мекенжайды көрсетсеңіз жеткілікті. Құпиясөзді, растау кодтарын, ЭЦҚ жабық кілттерін, толық ЖСН-ді немесе құпия деректері жасырылмаған құжат көшірмелерін жібермеңіз.',
        'Start with a description of your issue and a reply address. Do not email passwords, verification codes, private signing keys, full identification numbers or unredacted documents.',
      ),
    ],
  },
];
