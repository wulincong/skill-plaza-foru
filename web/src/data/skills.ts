/* ============================================================
   智能体广场 · 数据
   ------------------------------------------------------------
   只放事实字段。不填推测的日期、版本、评分或下载量。
   outputs / dependencies / limitations 均按条目列出，
   便于在界面里逐条核对，而不是藏在句子里。
   ============================================================ */

export interface Category {
  id: string
  name: string
}

export interface Audience {
  id: string
  name: string
}

export interface Skill {
  slug: string
  name: string
  identifier: string
  categoryId: string
  audiences: string[]
  summary: string
  introduction?: string
  tags: string[]
  preconditions: string
  outputs: string[]
  dependencies: string[]
  limitations: string[]
  minimalInput: string
}

export interface Feature {
  id: string
  catId: string
  title: string
  description: string
  tags: string[]
  slug: string
}

/* 业务分类：id 同时用作语义色名（见 tokens.css 的 --cat-*） */
export const CATEGORIES: Category[] = [
  { id: 'industry', name: '产业分析与专业建设' },
  { id: 'teaching', name: '课程开发与教学管理' },
  { id: 'career', name: '学习与就业' },
  { id: 'data', name: '训练数据治理' },
]

/* 适用角色 */
export const AUDIENCES: Audience[] = [
  { id: 'manager', name: '院校管理者' },
  { id: 'teacher', name: '教师' },
  { id: 'student', name: '学生' },
  { id: 'data', name: '数据团队' },
  { id: 'government', name: '政府部门' },
  { id: 'park', name: '产业园区' },
]

export const SKILLS: Skill[] = [
  {slug:'competency-assessment',name:'岗位胜任力测评',identifier:'competency-assessment',categoryId:'career',audiences:['student','teacher'],
   summary:'从平台招聘说明提炼岗位能力要求，对照简历、项目和实习经历，给出胜任力初评和提升任务。',tags:['胜任力测评','能力画像','招聘要求'],
   preconditions:'目标岗位及简历、项目或实习经历',outputs:['岗位胜任力初评网页','岗位能力与个人经历对照','任职条件核验与能力提升任务'],
   dependencies:['平台招聘接口提供招聘说明','用户提交的技能、经历或简历'],limitations:['按已有材料判断准备程度。材料缺项记为待核实，实操能力可通过后续任务验证。'],
   minimalInput:'使用 $competency-assessment，评估我的前端开发实习岗位准备情况。我掌握 Vue，独立完成过校园网站开发。请结合平台招聘说明分析。'},
  {slug:'job-matching',name:'岗位智能匹配',identifier:'job-matching',categoryId:'career',audiences:['student','teacher'],
   summary:'从平台招聘接口检索最多 100 个候选岗位，对照招聘要求与简历，推荐最多 20 个岗位。',tags:['岗位推荐','人岗匹配','求职报告'],
   preconditions:'目标岗位，可补充期望城市和简历',outputs:['岗位匹配报告网页','推荐岗位与招聘详情链接','匹配依据、能力差距和投递建议'],
   dependencies:['平台招聘接口提供岗位、招聘说明和详情链接','可补充简历或匿名经历摘要'],limitations:['只提供求职条件时按条件推荐。岗位状态以企业发布的信息为准。'],
   minimalInput:'使用 $job-matching，查询广州市前端开发实习岗位，结合我的简历推荐最多 20 个岗位。'},
  {
    slug: 'student-learning',
    name: '学生个性化学习规划',
    identifier: 'student-learning',
    categoryId: 'career',
    audiences: ['student', 'teacher'],
    summary: '把目标岗位所需的能力拆成学习单元，按你的基础和可用时间排出学习路径。',
    introduction: '对照岗位任务找出需要补足的知识和方法，查看阶段目标、每周安排和每日自测。有匹配课程时，可直接进入优才知路课程平台。',
    tags: ['学习路线', '课程匹配', '个性化学习'],
    preconditions: '目标岗位，可补充当前基础与可投入时间',
    outputs: ['岗位能力对照表与学习路径图', '每周时间分配与每日任务', '匹配的优才知路课程详情'],
    dependencies: ['优才知路课程平台提供课程名称、标签和课时', '目标岗位、当前基础与可投入时间'],
    limitations: ['待开放课程仅供拓展，学习权限以课程平台为准。'],
    minimalInput: '使用 $student-learning，我想做模型训练助理，有 Python 基础，每周5天每天1小时，请推荐平台课程并规划学习路线。',
  },
  {
    slug: 'industry-education-report',
    name: '产业分析与专业建设',
    identifier: 'industry-education-report',
    categoryId: 'industry',
    audiences: ['manager', 'government', 'park'],
    summary: '调研区域头部与规上企业的用人需求，结合公开资料和平台岗位库研判行业与技能变化，为专业建设和人才培养方案调整提供依据。',
    tags: ['产业分析', '人才需求', '专业建设'],
    preconditions: '报告读者、决策问题、目标地区和产业范围。涉及院校调整时提供专业与办学层次。',
    outputs: [
      '产业报告网页',
      '区域企业样本、产业趋势与岗位技能证据',
      '培养方案调整依据、数据来源及报告原件',
    ],
    dependencies: [
      '企业招聘原文、公开行业与企业资料，结合平台岗位库的统计和岗位说明抽样',
      '可提供培养方案、企业访谈、毕业生跟踪、在校生学情和实训条件',
    ],
    limitations: [
      '企业身份和本地用工按实际原文核验。课程、招生与实训调整还需核对学校的实施条件。',
    ],
    minimalInput:
      '使用 $industry-education-report，调研佛山工业机器人头部和规上企业的用人需求及技能变化，为高职工业机器人技术专业调整实训提供依据。',
  },
  {
    slug: 'training-program-design',
    name: '人才培养方案生成智能体',
    identifier: 'training-program-design',
    categoryId: 'industry',
    audiences: ['manager', 'teacher'],
    summary: '基于平台岗位库，按岗位能力模型拆解典型工作任务与能力要求，生成或修订高职专业人才培养方案。',
    introduction: '结合平台岗位数据和国家专业教学标准确定职业面向，将岗位群、典型工作任务和能力项对应到培养目标、课程体系与实践教学，并校核学时学分。',
    tags: ['人才培养方案', '岗位能力模型', '课程体系'],
    preconditions: '专业名称与代码、办学层次与学制、服务区域、目标产业',
    outputs: [
      '人才培养方案网页与依据附录',
      '可编辑 Word 版',
      '课程体系与学时学分校验记录',
      '课程开发任务包',
      '新旧版差异报告（提供旧版时）',
    ],
    dependencies: [
      '平台岗位库提供目标区域与产业的岗位需求数据',
      '对照同类培养方案和国家专业教学标准原文，结合本校办学条件开展编制',
    ],
    limitations: [
      '总学时、实践教学比例、选修学时等通过校核后交付。师资、实训条件及合作企业以校方资料为准。',
    ],
    minimalInput:
      '使用 $training-program-design，为我校高职三年制大数据技术专业（510205）制订产教融合人才培养方案，服务广东省的数字经济产业。',
  },
  {
    slug: 'course-development',
    name: '课程开发智能体',
    identifier: 'course-development',
    categoryId: 'teaching',
    audiences: ['teacher', 'manager'],
    summary: '从平台岗位库的招聘说明提炼典型工作任务，将岗位能力要求转化为课程大纲、实训任务和评价方案。',
    introduction: '可接收人才培养方案的课程开发任务包。将能力项对应到知识、技能和考核要求，按提供的课程标准、职业技能标准原文逐项核对。',
    tags: ['课程开发', '任务驱动', '课程标准'],
    preconditions: '课程名称与定位、目标岗位或岗位群、总课时，或提供课程开发任务包',
    outputs: [
      '16–18 周课程大纲（模块、任务与评价）',
      '知识点、技能点与考核要求对照表',
      '单元教学设计样例与实训任务书（前两个模块）',
      '课程评价方案（权重与合格标准）',
      '教学资源准备清单',
      '课程包、课程网页与相关标准核对表',
    ],
    dependencies: [
      '典型工作任务依据平台岗位库抽取的招聘说明原文或用户材料',
      '课程与职业技能标准以知识库或用户提供的原文为准',
    ],
    limitations: [
      '大纲中的知识点须对应能力项和考核点。目标岗位材料不足时，请用户确认如何补充。',
    ],
    minimalInput:
      '使用 $course-development，基于培养方案任务包开发《Hadoop 大数据平台运维》完整课程（72 课时，面向数据平台运维岗位群）。',
  },
  {
    slug: 'tech-forecast',
    name: '新岗位·新技术预判',
    identifier: 'tech-forecast',
    categoryId: 'industry',
    audiences: ['manager', 'teacher', 'data'],
    summary: '结合平台岗位库和公开产业资料，比较新兴技术与传统方向的岗位要求，研判技能变化和人才培养方向。',
    tags: ['技术预判', '新兴岗位', '培训方向'],
    preconditions: '目标地区、技术方向和研判时间范围',
    outputs: [
      '技术与岗位研判报告网页',
      '技能演进桑基图',
      '新兴岗位与新兴技能预测表',
      '培训方向建议表',
    ],
    dependencies: [
      '平台岗位库提供同一时期不同方向的岗位数据',
      '公开产业资料及行业资料用于分析技术进展和未来变化',
    ],
    limitations: [
      '单期岗位数据用于比较现状。未来需求研判依据可核对的多期资料或公开来源，并说明依据和范围。',
    ],
    minimalInput:
      '使用 $tech-forecast，面向广东省高职院校，预判未来 1–3 年人工智能与机器人方向的新兴岗位与培训建议。',
  },
  {
    slug: 'doc-translate',
    name: '文档翻译',
    identifier: 'doc-translate',
    categoryId: 'teaching',
    audiences: ['teacher', 'manager', 'student'],
    summary: '把 PDF 全文翻译为目标语言，保留原图并翻译图注，重排为对齐原文纸张、分栏和章节层级的译文 PDF。',
    tags: ['文档翻译', 'PDF 排版', '图注翻译'],
    preconditions: 'PDF 文档（文本层可提取）+ 目标语言',
    outputs: [
      '与原文章节结构对齐的译文 PDF',
      '按章节翻译并统一术语',
      '保留原图、翻译图注并插回对应章节',
      '简短完成说明（页数与结构对齐情况）',
    ],
    dependencies: [
      '含可提取文本的 PDF 原件',
      '译文的目标语言',
    ],
    limitations: [
      '只对齐宏观结构（纸张、单双栏、标题层级），不逐像素复刻原版式。',
      '扫描件（无文本层）与加密 PDF 不支持，运行时如实告知。',
      '图内文字保持原样；图片位置随译文重排，上传单文件上限 6MB。',
    ],
    minimalInput:
      '使用 $doc-translate，上传一份 PDF 文档并翻译为中文（示例：上传英文课件 PDF，要求全文翻译成中文）。',
  },
  {
    slug: 'classroom-assistant',
    name: '课堂助教',
    identifier: 'classroom-assistant',
    categoryId: 'teaching',
    audiences: ['teacher', 'student'],
    summary: '依据教师提供的课程材料回答问题、梳理教学要点并编写课堂练习，方便按引用核对原文。',
    tags: ['课程资料', '课堂练习', '课程答疑'],
    preconditions: '本次明确授权的课程材料',
    outputs: [
      '标注资料出处的课堂答疑',
      '教学要点梳理',
      '练习题与参考答案',
    ],
    dependencies: [
      '教师明确授权并提供的课程资料',
    ],
    limitations: [
      '只回答授权资料覆盖范围内的问题，范围外会明确说明。',
      '练习题在教师确认前只作为草稿，不直接计分。',
    ],
    minimalInput:
      '使用 $classroom-assistant，基于我上传的《新能源汽车概论》第 3 章资料，生成 5 道课堂练习并附答案要点。',
  },
  {
    slug: 'courseware-studio',
    name: '智能课件生成',
    identifier: 'courseware-studio',
    categoryId: 'teaching',
    audiences: ['teacher'],
    summary: '在允许的教材与实训材料范围内生成课证对齐、逐页出处可查的课件，实训安全内容确认后定稿。',
    tags: ['课件生成', '课证对齐', '证据可查'],
    preconditions: '教学单元主题、课时数与允许使用的材料范围',
    outputs: [
      '可编辑 PPTX 课件',
      '课件网页预览版',
      '逐页出处与课标对齐标注',
      '版权与授权状态清单',
      '教师待确认清单（实训安全步骤）',
      '资源入库清单',
    ],
    dependencies: [
      '教材章节、教案或实训指导书（上传或明确列示）',
      '可选：课程标准条目、学生程度、自备图片素材',
    ],
    limitations: [
      '课件内容只来自允许的材料，未覆盖要点标注待教师补充，不用通用知识顶替。',
      '图片只用教师素材与教材原文图，示意图明确标注，不生成图片冒充设备实图。',
      '涉及实训安全的内容未经教师确认步骤顺序，不定稿导出。',
    ],
    minimalInput:
      '使用 $courseware-studio，为《工业机器人现场编程》单元「工具坐标标定」生成 2 课时课件，材料用我上传的教材第 4 章与实训指导书任务三。',
  },
  {
    slug: 'ai-interview',
    name: 'AI模拟面试',
    identifier: 'ai-interview',
    categoryId: 'career',
    audiences: ['teacher', 'student'],
    summary: '围绕目标岗位逐题模拟面试，根据你的回答追问。练习后引用回答原话，给出复盘和重答建议。',
    tags: ['模拟面试', '就业辅导', '回答复盘'],
    preconditions: '目标岗位，可选岗位说明和匿名经历',
    outputs: [
      '逐题问答与追问记录',
      '按岗位能力整理的对话复盘',
      '原话引用与待验证项清单',
      '同题重答与两次回答的变化',
    ],
    dependencies: [
      '目标岗位名称',
      '可选的岗位职责、匿名简历或项目片段',
    ],
    limitations: [
      '复盘依据本次练习中的回答和用户提供的材料，用于改进面试表达。',
    ],
    minimalInput:
      '使用 $ai-interview，我应聘新能源汽车售后技术支持，实训中负责记录充电故障码。请用中文做两道主问题的完整模拟，先问第一题。',
  },
  {
    slug: 'career-guidance',
    name: '职业规划与就业指导',
    identifier: 'career-guidance',
    categoryId: 'career',
    audiences: ['student'],
    summary: '结合个人经历与目标岗位要求，参考平台岗位库的招聘统计，给出求职方向、简历修改和分阶段行动建议。',
    introduction: '对照岗位要求梳理可以用项目和实习经历说明的能力。需要了解地区或行业需求时，查询平台岗位库的岗位分布与任职门槛。',
    tags: ['职业定位', '岗位匹配', '求职计划'],
    preconditions: '目标岗位或方向 + 简历、经历摘要',
    outputs: [
      '求职方向与岗位匹配分析',
      '简历与求职材料改进建议',
      '按周拆分的求职行动计划',
      '录用机会比较与待核实问题',
    ],
    dependencies: [
      '目标岗位或职业方向',
      '简历、经历摘要或其他可核验材料',
      '平台岗位库提供按地区、岗位等条件查询的招聘统计',
    ],
    limitations: [
      '建议以提交的经历和所查岗位数据为依据。具体薪资与录用条件以企业通知为准。',
    ],
    minimalInput:
      '使用 $career-guidance，目标是 Java 后端实习，请根据我的匿名简历和岗位描述列出匹配证据、关键缺口和 30 天行动计划。',
  },
  {
    slug: 'resume-police',
    name: '简历诊断与优化',
    identifier: 'resume-police',
    categoryId: 'career',
    audiences: ['student', 'teacher'],
    summary: '逐句检查简历中的职责、项目贡献和成果，给出可直接替换的改稿，也可按经历生成面试追问。',
    tags: ['简历审查', '项目改写', '面试出题'],
    preconditions: '匿名简历或一段项目经历',
    outputs: ['原句诊断与修改建议', '可复制的简历改稿', '按需生成的面试问题、追问与评价要点'],
    dependencies: ['本人简历或经历片段', '可选的目标岗位、职级和招聘要求'],
    limitations: ['对话可在广场历史中查看，请先移除姓名、电话等信息。缺少材料支持的成果会标记为待补。'],
    minimalInput: '使用 $resume-police，我投测试实习。原句是“负责接口测试”，实际做了登录接口的过期令牌用例并复现了一个缺陷。请解释原句的问题，给我一句可直接替换的写法。',
  },
  {
    slug: 'training-data-qa',
    name: '训练样本构造与标注质检',
    identifier: 'training-data-qa',
    categoryId: 'data',
    audiences: ['data'],
    summary: '依据提交的数据和标注规则构造候选训练样本，检查重复、数据泄漏和分布偏差，整理人工抽检清单。',
    tags: ['数据治理', '标注质检', '训练数据'],
    preconditions: '治理数据、任务模板和标注规则',
    outputs: [
      '训练样本数据集（带来源标注）',
      '质检报告（重复、泄漏、分布、规则）',
      '专家抽检任务包',
      '数据集版本说明',
    ],
    dependencies: [
      '已完成治理的数据表或数据文件',
      '明确的任务模板和标注规则',
    ],
    limitations: [
      '样本和质量统计以提交的数据为范围。验收时由业务人员确认抽检结果。',
    ],
    minimalInput:
      '使用 $training-data-qa，对我提供的就业意向调查数据构造训练样本，标注字段以附带规则文件为准。',
  },
  {
    slug: 'wechat-report',
    name: '区域人才需求报告',
    identifier: 'wechat-report',
    categoryId: 'industry',
    audiences: ['manager', 'teacher', 'data'],
    summary: '用平台岗位库和地区官方资料分析产业人才需求，生成适合微信公众号阅读的报告图片。',
    tags: ['公众号图文', '人才需求', '产业报告'],
    preconditions: '目标地区、产业与报告读者',
    outputs: ['人才需求报告图片', '分享网页与图片下载包'],
    dependencies: ['平台岗位库提供岗位结构、学历、经验和薪酬统计', '地区官方资料用于核对产业背景'],
    limitations: ['图片供阅读和审核。保存公众号草稿需确认报告及存稿操作。'],
    minimalInput: '使用 $wechat-report，为广东省人工智能产业生成一份人才需求报告，读者是院校管理者；直接交付报告图片。',
  },
  {
    slug: 'class-placement',
    name: '智能分班',
    identifier: 'class-placement',
    categoryId: 'teaching',
    audiences: ['manager', 'teacher'],
    summary: '根据学生名单、测评结果和方向志愿进行均衡或分层分班，生成班级名册和可复核的分班记录。',
    tags: ['均衡分班', '分层分班', '审计复现'],
    preconditions: '学生名单（CSV 或 Excel）、班级数量、容量与分班方式',
    outputs: [
      '每班名册 CSV 与全员名册',
      '班级画像对比报告网页（分布图与均值差）',
      '分班参数、过程记录与复现材料',
      '分层模式的志愿满足率与未满足原因',
    ],
    dependencies: [
      '学生名单（编号或姓名必需，性别、成绩、测评、志愿可部分缺失）',
      '分班参数：班级数量、每班容量上限、均衡或分层模式',
    ],
    limitations: [
      '确认前可重新分班一次，两次结果均可复核。',
      '分层分班需要测评数据，特殊分班约束以校方提供的要求为准。',
    ],
    minimalInput: '使用 $class-placement，上传名单后按均衡模式分 6 个班，每班上限 50 人，维度按成绩与性别。',
  },
  {
    slug: 'course-scheduling',
    name: '排课智能体',
    identifier: 'course-scheduling',
    categoryId: 'teaching',
    audiences: ['manager', 'teacher'],
    summary: '按教学任务、场地和校历编排课表，统筹企业轮岗、证书考试和双师同堂，支持学期内调课。',
    tags: ['教务排课', '实训场地', '企业轮岗', '调课'],
    preconditions: '教学任务、教师与班级名单、场地、作息及校历',
    outputs: [
      '课表备选方案与对比网页',
      '未排课程的冲突原因与调整建议',
      '选定方案的班级、教师和教室 Excel 课表',
      '课程日历与调课变更清单',
    ],
    dependencies: [
      '教学任务、师生编班、教室与实训设备资源、作息及校历资料',
      '可补充企业轮岗批次、职业技能等级证书考试安排、双师授课及场地占用要求',
    ],
    limitations: [
      '以班级为排课单位。遇到无法排入的课程，列出冲突原因，由教务人员确认调整后重排。',
    ],
    minimalInput: '使用 $course-scheduling，上传教学任务、班级、教室、作息与校历模板，生成三套方案并推荐。',
  },
  {
    slug: 'teaching-diagnosis',
    name: '学勤与教学诊断',
    identifier: 'teaching-diagnosis',
    categoryId: 'teaching',
    audiences: ['manager', 'teacher'],
    summary: '分析学校提供的考勤、成绩与评教数据，按班级、课程和专业诊断教学运行，记录改进措施并支持复诊。',
    tags: ['学勤诊断', '教学诊断', '考勤与成绩'],
    preconditions: '诊断周期、覆盖范围、考勤与成绩',
    outputs: [
      '按班级、教师或课程、专业呈现的诊断报告网页',
      '数据质量检查结果与每条结论的范围、样本量',
      '经确认的教学改进措施记录',
      '授权后的风险预警名单（独立文件）',
      '同口径复诊对比与成长档案趋势',
    ],
    dependencies: [
      '学校提供考勤与成绩。排查原因时可补充评教、课堂行为或教学进度',
      '跨周期复诊需要上一周期的指标或报告文件',
    ],
    limitations: [
      '复诊比较沿用同一统计口径。样本量不足时描述现状。',
      '报告呈现分组统计。个人风险名单须在授权并确认阈值后单独交付。',
    ],
    minimalInput: '使用 $teaching-diagnosis，上传本学期考勤与成绩表，诊断大数据技术专业 2401-2403 班的教学运行，读者是专业负责人。',
  },
]

/* 效果预览：左侧业务列表 + 右侧产物示意 */
export const FEATURES: Feature[] = [  {
    id: 'industry',
    catId: 'industry',
    title: '区域产业与企业用人调研',
    description: '核对区域企业的用人要求和产业、技能变化，为人才培养方案及实训调整提供依据。',
    tags: ['企业调研', '技能需求', '专业建设'],
    slug: 'industry-education-report',
  },
  {
    id: 'teaching',
    catId: 'teaching',
    title: '课程开发与实训设计',
    description: '从平台招聘说明提炼典型工作任务，设计教学模块、实训任务和考核要求。',
    tags: ['课程大纲', '实训任务', '课程评价'],
    slug: 'course-development',
  },
  {
    id: 'interview',
    catId: 'career',
    title: '模拟面试与复盘',
    description: '围绕目标岗位逐题练习，结合回答原话了解需要补充的经历和表达。',
    tags: ['岗位要求', '逐题追问', '回答复盘'],
    slug: 'ai-interview',
  },
  {
    id: 'data',
    catId: 'data',
    title: '训练样本构造与质检',
    description: '按标注规则构造候选样本，检查重复与泄漏，整理人工抽检清单。',
    tags: ['数据集划分', '泄漏检查', '专家抽检'],
    slug: 'training-data-qa',
  },
]

export const bySlug = new Map(SKILLS.map(s => [s.slug, s] as const))

/* $ 选择器的类别筛选：取技能在静态表里的业务分类，前三类各自成组，其余归入「其他」 */
const FILTER_CATEGORIES = ['industry', 'teaching', 'career']
export const SKILL_FILTERS: { id: string; name: string }[] = [
  { id: 'all', name: '全部' },
  ...CATEGORIES.filter(c => FILTER_CATEGORIES.includes(c.id)).map(c => ({ id: c.id, name: '#' + c.name })),
  { id: 'other', name: '#其他' },
]
export const skillFilterOf = (slug: string) => {
  const category = bySlug.get(slug)?.categoryId
  return category && FILTER_CATEGORIES.includes(category) ? category : 'other'
}

/** 在线对话默认通用智能体：后端 skill 字段值与运行记录显示名（不进 SKILLS 卡片清单） */
export const GENERAL_SKILL_ID = 'general'
export const GENERAL_SKILL_NAME = '通用智能体'

export function catOf(id: string): Category {
  return CATEGORIES.find(c => c.id === id) ?? { id: 'industry', name: id }
}

export function audOf(id: string): Audience {
  return AUDIENCES.find(a => a.id === id) ?? { id, name: id }
}
