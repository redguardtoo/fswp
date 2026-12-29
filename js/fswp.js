// 转义正则表达式特殊字符
function fswpEscapeForCharClass(s) {
  return s.replace(/[-\\\]^]/g, m => "\\" + m);
}

// 将搜索模式扩展为正则表达式
function fswpExpandPatternToRegex(pattern) {
  let regex = ".*";
  for (const ch of pattern.toLowerCase()) {
    let chars = ch;
    if (fswpPinyinInitialMap[ch]) {
      chars += fswpPinyinInitialMap[ch];
    }
    chars = fswpEscapeForCharClass(chars);
    regex += `[${chars}].*`;
  }
  return new RegExp(regex, 'i');
}

// 获取所有可见文本节点
function fswpGetTextNodes(root) {
  let walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      if (!node.parentElement) return NodeFilter.FILTER_REJECT;

      // reject hidden nodes
      let style = window.getComputedStyle(node.parentElement);
      if (style.display === "none" || style.visibility === "hidden"){
        return NodeFilter.FILTER_REJECT;
      }

      // reject search input itself
      if (node.parentElement.closest('#fswpSearchContainer')) {
        return NodeFilter.FILTER_REJECT;
      }

      // reject css/js notes
      const parent = node.parentElement;
      const tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') {
        return NodeFilter.FILTER_REJECT;
      }

      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
}

// 执行实际搜索
function fswpPerformSearch(keyword, resultsDiv, parentElement) {
  const textNodes = fswpGetTextNodes(parentElement);
  let matches = [];

  const re = fswpExpandPatternToRegex(keyword);
  textNodes.forEach(node => {
    const text = node.nodeValue.trim();
    if (re.test(text)) {
      matches.push({ node, text });
    }
  });

  // 清空结果容器
  resultsDiv.innerHTML = "";

  if (matches.length === 0) {
    resultsDiv.innerHTML = "<p style='color:#999;text-align:center;padding:20px;'>😕 没有找到匹配项<br><small>试试其他关键词</small></p>";
    return;
  }

  // 使用 DocumentFragment 优化性能
  const fragment = document.createDocumentFragment();

  matches.forEach((m, index) => {
    const link = document.createElement("a");
    link.href = "#";
    link.style.cssText = `
      display: block;
      padding: 2px 6px;
      border-radius: 3px;
      transition: background 0.15s;
      text-decoration: none;
      color: #333;
      font-size: 13px;
      line-height: 1.5;
    `;

    // 悬停效果
    link.addEventListener('mouseenter', function() {
      this.style.backgroundColor = '#f0f4f8';
    });
    link.addEventListener('mouseleave', function() {
      this.style.backgroundColor = 'transparent';
    });

    // 显示序号
    const prefix = document.createElement('span');
    prefix.textContent = `${index + 1}. `;
    prefix.style.cssText = `
      color: #999;
      font-size: 12px;
      margin-right: 2px;
    `;
    link.appendChild(prefix);

    // 截断过长的文本
    const displayText = m.text.length > 100 ? m.text.substring(0, 100) + "..." : m.text;
    const textNode = document.createTextNode(displayText);
    link.appendChild(textNode);

    link.onclick = (event) => {
      event.preventDefault();
      const el = m.node.parentElement;

      // 清除之前的高亮
      document.querySelectorAll('.fswp-highlight').forEach(el => {
        el.classList.remove('fswp-highlight');
        el.style.background = '';
        el.style.boxShadow = '';
      });

      // 高亮当前条目，持续5秒
      el.classList.add('fswp-highlight');
      el.style.transition = 'background 0.3s';
      el.style.background = '#ffeb3b';
      el.style.boxShadow = '0 0 15px rgba(255, 235, 59, 0.6)';

      // 滚动到元素位置
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });

      // 滚动结果列表中的当前项到可视区域
      link.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

      // 移除高亮
      setTimeout(() => {
        el.classList.remove('fswp-highlight');
        el.style.background = '';
        el.style.boxShadow = '';
      }, 8000);

      // 隐藏搜索对话框
      fswpRemoveSearchInterface();
    };

    fragment.appendChild(link);
  });

  resultsDiv.appendChild(fragment);
}

// 搜索入口函数
function fswpJumpToMatchedTextNode(parentElement) {
  // 直接获取原始值
  const keyword = this.value.replace(/[^A-Za-z ]/g, '').trim();
  const resultsDiv = document.getElementById("fswpResults");
  if (!resultsDiv) {
    return;
  }

  // 立即清空结果显示
  if (!keyword) {
    resultsDiv.innerHTML = "";
    return;
  }

  if (keyword.length < 2) {
    resultsDiv.innerHTML = "<p style='color:#999;text-align:center;padding:10px;'>输入至少两个字符</p>";
    return;
  }

  // 显示加载提示
  resultsDiv.innerHTML = "<p style='color:#999;text-align:center;padding:10px;'>搜索中...</p>";

  fswpPerformSearch(keyword, resultsDiv, parentElement);
}

// 防抖函数
function fswpDebounce(func, delay) {
  let timeoutId;
  return function(...args) {
    const context = this;
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      func.apply(context, args);
    }, delay);
  };
}

// 检查是否为移动设备
function fswpIsMobile() {
  return /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile/i.test(navigator.userAgent);
}

// 创建搜索界面
function fswpCreateSearchInterface(parentElement = document.body) {
  // 避免重复创建
  if (document.getElementById('fswpInput')) {
    console.log('搜索界面已存在');
    return;
  }

  const isMobile = fswpIsMobile();

  // 创建容器 div
  const container = document.createElement('div');
  container.id = 'fswpSearchContainer';
  container.style.position = 'fixed';
  container.style.zIndex = '9999';
  container.style.backgroundColor = 'white';
  container.style.boxShadow = '0 2px 10px rgba(0,0,0,0.1)';
  container.style.padding = '10px';
  container.style.boxSizing = 'border-box';

  // 根据设备类型设置位置和宽度
  if (isMobile) {
    // 移动端：贴顶，全屏宽度
    container.style.top = '0';
    container.style.left = '0';
    container.style.right = '0';
    container.style.width = '100%';
    container.style.maxWidth = '100%';
    container.style.borderRadius = '0';
    container.style.padding = '12px 16px';
    container.style.maxHeight = '100vh';
  } else {
    // 桌面端：居中，固定宽度
    container.style.top = '50%';
    container.style.left = '50%';
    container.style.transform = 'translate(-50%, -50%)';
    container.style.width = '500px';
    container.style.maxWidth = '90%';
    container.style.borderRadius = '8px';
    container.style.maxHeight = '80vh';
  }

  // 创建标题容器（增加高度以确保关闭按钮不重叠）
  const headerContainer = document.createElement('div');
  headerContainer.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    min-height: ${isMobile ? '44px' : '36px'};
    padding-right: ${isMobile ? '40px' : '36px'};
    position: relative;
  `;

  // 标题
  const title = document.createElement('div');
  title.textContent = '🔍 页面英文模糊搜索和拼音首字母搜索';
  title.style.cssText = `
    font-size: ${isMobile ? '15px' : '14px'};
    font-weight: bold;
    color: #333;
    line-height: 1.4;
    flex: 1;
  `;
  headerContainer.appendChild(title);

  // 关闭按钮
  const closeButton = document.createElement('button');
  closeButton.textContent = '✕';
  closeButton.style.cssText = `
    position: absolute;
    top: 50%;
    right: 0;
    transform: translateY(-50%);
    border: none;
    background: #f44336;
    font-size: ${isMobile ? '20px' : '18px'};
    font-weight: bold;
    cursor: pointer;
    color: white;
    padding: 0;
    width: ${isMobile ? '32px' : '28px'};
    height: ${isMobile ? '32px' : '28px'};
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: background-color 0.2s;
  `;
  closeButton.setAttribute('aria-label', '关闭搜索');

  closeButton.addEventListener('mouseenter', function() {
    this.style.backgroundColor = '#d32f2f';
  });

  closeButton.addEventListener('mouseleave', function() {
    this.style.backgroundColor = '#f44336';
  });

  closeButton.addEventListener('click', function() {
    fswpRemoveSearchInterface();
  });

  headerContainer.appendChild(closeButton);

  // 创建输入框
  const input = document.createElement('input');
  input.addEventListener('input', function() {
    this.value = this.value.replace(/[^A-Za-z ]/g, '');
  });
  input.id = 'fswpInput';
  input.type = 'search';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = '输入英文或拼音首字母...';
  input.setAttribute('aria-label', '搜索页面内容');

  input.style.width = '100%';
  input.style.padding = '8px 12px';
  input.style.fontSize = isMobile ? '16px' : '14px';
  input.style.border = '1px solid #ddd';
  input.style.borderRadius = '4px';
  input.style.outline = 'none';
  input.style.boxSizing = 'border-box';

  // 输入框悬停和聚焦效果
  input.addEventListener('mouseenter', function() {
    this.style.borderColor = '#999';
  });

  input.addEventListener('mouseleave', function() {
    this.style.borderColor = '#ddd';
  });

  input.addEventListener('focus', function() {
    this.style.borderColor = '#4CAF50';
    this.style.boxShadow = '0 0 5px rgba(76, 175, 80, 0.3)';
  });

  input.addEventListener('blur', function() {
    this.style.borderColor = '#ddd';
    this.style.boxShadow = 'none';
  });

  // ========== 数字快捷键功能 ==========
  // 存储当前搜索结果中的链接元素
  let currentResultLinks = [];

  // 更新当前结果链接列表
  function fswpUpdateResultLinks() {
    const resultsDiv = document.getElementById('fswpResults');
    if (!resultsDiv) {
      currentResultLinks = [];
      return;
    }
    // 获取所有直接子元素中的 a 标签
    const links = resultsDiv.querySelectorAll('a');
    currentResultLinks = Array.from(links);
  }

  // 根据数字索引点击对应的链接
  function fswpClickResultByNumber(num) {
    if (num < 1 || num > 9) return;

    const index = num - 1;
    if (index < currentResultLinks.length) {
      const link = currentResultLinks[index];
      // 模拟点击
      const clickEvent = new MouseEvent('click', {
        view: window,
        bubbles: true,
        cancelable: true
      });
      link.dispatchEvent(clickEvent);
    } else {
      // 提示用户该序号不存在
      const resultsDiv = document.getElementById('fswpResults');
      if (resultsDiv) {
        // 显示临时提示
        const tip = document.createElement('div');
        tip.textContent = `⚠️ 只有 ${currentResultLinks.length} 个结果`;
        tip.style.cssText = `
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          background: rgba(0,0,0,0.8);
          color: white;
          padding: 12px 24px;
          border-radius: 8px;
          font-size: 14px;
          z-index: 10000;
          animation: fswpFadeOut 1.5s forwards;
        `;
        // 添加淡出动画
        const style = document.createElement('style');
        style.textContent = `
          @keyframes fswpFadeOut {
            0% { opacity: 1; }
            70% { opacity: 1; }
            100% { opacity: 0; transform: translate(-50%, -60%); }
          }
        `;
        document.head.appendChild(style);
        document.body.appendChild(tip);
        setTimeout(() => {
          tip.remove();
          style.remove();
        }, 1500);
      }
    }
  }

  // 键盘事件监听 - 数字键 1-9
  input.addEventListener('keydown', function(e) {
    // 只处理数字键 1-9
    if (e.key >= '1' && e.key <= '9') {
      // 如果没有按 Ctrl/Cmd/Alt 等修饰键
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const num = parseInt(e.key);
        // 更新链接列表
        fswpUpdateResultLinks();
        // 尝试点击对应的链接
        fswpClickResultByNumber(num);
        // 阻止默认行为（防止数字输入到输入框中）
        e.preventDefault();
      }
    }
  });

  // 当搜索结果更新时，自动更新链接列表
  // 通过 MutationObserver 监听结果变化
  const results = document.createElement('div');
  results.id = 'fswpResults';
  results.style.marginTop = '6px';
  results.style.fontSize = '13px';
  results.style.maxHeight = isMobile ? '65vh' : '300px';
  results.style.padding = '2px 0';
  results.style.overflowY = 'auto';
  results.setAttribute('role', 'list');

  // 监听 results 的内容变化
  const observer = new MutationObserver(function() {
    fswpUpdateResultLinks();
  });
  observer.observe(results, {
    childList: true,
    subtree: true
  });

  // 组装容器
  container.appendChild(headerContainer);
  container.appendChild(input);
  container.appendChild(results);

  // 添加到父元素
  parentElement.appendChild(container);

  // 创建防抖版本的搜索函数
  const debouncedSearch = fswpDebounce(function() {
    fswpJumpToMatchedTextNode.call(this, parentElement);
  }, 300);

  // 保存防抖函数引用
  input._fswpDebouncedSearch = debouncedSearch;

  // 添加事件监听
  input.addEventListener('input', debouncedSearch);

  // ========== 自动获取焦点的增强处理 ==========
  function attemptFocus(retries = 5) {
    if (retries <= 0) {
      console.log('自动聚焦失败');
      return;
    }

    try {
      input.focus();

      if (document.activeElement === input) {
        console.log('自动聚焦成功');
        if (isMobile) {
          setTimeout(() => {
            input.click();
          }, 100);
        }
        return;
      }
    } catch(e) {
      // 忽略错误
    }

    setTimeout(() => {
      attemptFocus(retries - 1);
    }, 200);
  }

  // 初始聚焦尝试
  setTimeout(function() {
    attemptFocus(5);
  }, 300);

  // 点击容器内部时保持输入框焦点
  document.addEventListener('click', function onDocumentClick(e) {
    const container = document.getElementById('fswpSearchContainer');
    if (!container) {
      document.removeEventListener('click', onDocumentClick);
      return;
    }

    if (container.contains(e.target) && e.target !== input) {
      setTimeout(() => {
        input.focus();
      }, 10);
    }
  });

  console.log('搜索界面已创建');
}

// 移除搜索界面
function fswpRemoveSearchInterface() {
  const container = document.getElementById('fswpSearchContainer');
  if (container) {
    container.remove();
  }
  console.log('搜索界面已移除');
}

// 切换搜索界面
function fswpToggleSearchInterface(parentElement = document.body) {
  const existingInput = document.getElementById('fswpInput');
  if (existingInput) {
    fswpRemoveSearchInterface();
  } else {
    fswpCreateSearchInterface(parentElement);
  }
}

// 键盘快捷键
document.addEventListener('keydown', function(e) {
  // ESC 键关闭
  if (e.key === 'Escape') {
    const container = document.getElementById('fswpSearchContainer');
    if (container) {
      fswpRemoveSearchInterface();
    }
  }
});

const fswpPinyinInitialMap = {
  a: "阿啊呵爱哀挨碍埃癌艾唉矮哎蔼隘安案按暗岸俺黯鞍氨庵昂肮奥澳傲熬凹袄懊拗",
  b: "把八吧巴爸罢拔叭芭霸靶扒疤跋坝耙捌百白败摆伯拜柏掰办半版般班板伴搬扮斑颁瓣拌扳绊帮邦棒膀榜傍绑磅谤梆镑蚌报保包暴宝抱薄胞爆鲍饱堡曝刨褒豹雹苞被北备背悲辈杯倍贝碑卑惫悖狈本奔笨夯崩绷蹦泵蚌比必笔毕币避闭鼻彼逼壁臂弊碧鄙毙蔽庇匕璧痹编便边变遍辩辨贬鞭辫扁匾蝙表标彪别憋瘪鳖宾滨彬斌鬓缤濒并病兵冰饼丙柄秉禀波播博伯勃薄拨泊柏剥玻驳卜脖搏膊簸掰舶跛菠渤不部布步补捕怖卜簿哺埠",
  c: "擦才采菜财材彩裁猜蔡踩睬参餐残惨灿惭掺蚕藏苍仓沧舱草操曹糙槽策测侧厕册参曾层蹭查察差茶插刹叉茬喳岔差柴拆豺产颤缠禅蝉馋铲搀阐掺长场常唱厂尝昌肠偿畅倡倘敞猖超朝潮炒吵抄嘲钞绰巢车彻撤扯澈称陈沉晨尘臣趁衬辰忱成城程称承诚盛乘呈撑惩澄秤橙逞铛吃持迟尺赤斥池痴齿驰耻翅匙侈弛重冲充崇虫宠抽愁仇丑筹臭酬绸瞅畴稠出处除初楚触储础厨畜橱雏矗锄揣传穿川船串喘创窗床闯幢疮吹垂炊锤捶春纯唇蠢醇淳椿绰戳此次词差刺辞慈磁赐瓷兹雌祠从匆聪丛葱囱凑促粗簇醋卒窜篡脆粹催摧崔翠悴存村寸错措搓挫撮",
  d: "大打达答搭瘩代带待戴袋呆贷逮歹怠但单担弹淡旦蛋胆诞丹耽氮当党荡档挡铛到道导倒岛刀悼盗蹈捣祷叨稻的得德等登灯邓凳瞪蹬地第提底低帝弟敌抵递滴迪蒂堤笛缔涤嘀点电店典颠甸淀垫殿滇奠惦掂碘巅佃玷调掉吊雕刁钓叼爹跌叠迭碟谍蝶定订顶丁盯钉鼎叮丢动东懂冬洞冻董栋都斗豆抖逗兜陡蚪痘都读度独毒督渡肚杜睹堵赌妒镀断段短端锻缎对队堆兑顿盾吨敦蹲钝盹囤墩多夺朵躲舵堕踱咄跺哆惰垛驮",
  e: "额俄恶饿哦鹅扼愕遏噩娥峨鄂讹蛾鳄恩而二儿尔耳饵贰",
  f: "发法罚乏伐阀筏反饭犯翻范凡烦返番贩繁泛帆矾方放房访防仿芳妨纺坊肪非费飞废肥啡沸菲肺匪诽吠妃分份纷奋愤粉氛芬坟焚粪忿吩风封丰峰疯锋逢奉缝凤讽冯蜂枫佛否夫府服复父负副福富付妇附佛幅伏符赴腐浮扶腹抚覆肤赋弗傅辅拂甫俯斧缚咐脯袱俘敷芙孵辐蝠",
  g: "咖尬轧改该概盖丐钙溉感干敢赶甘肝杆尴赣橄竿秆柑刚港钢岗纲缸扛杠冈肛高告稿搞糕膏羔镐个革各歌格哥戈隔葛割阁胳搁疙鸽屹给根跟更耿耕颈庚羹梗埂工公共供功攻宫贡恭巩躬弓拱汞蚣够购构狗沟勾苟钩垢故古顾股鼓姑骨固孤谷估雇辜咕沽菇挂瓜刮寡褂卦怪乖拐关观管官馆惯冠贯罐灌棺广光逛规归贵鬼桂跪柜轨瑰诡龟硅闺癸滚棍国过果锅郭裹",
  h: "哈蛤还海孩害嘿咳亥骇汉喊含寒汗韩憾涵函翰撼罕旱捍酣悍憨焊行航巷杭夯好号毫豪浩耗皓嚎镐和何合河喝赫核吓贺盒呵禾荷鹤褐黑嘿很恨狠痕横衡恒哼红轰洪鸿哄宏虹弘烘后候厚侯喉吼猴乎护呼胡户湖忽互糊虎壶狐沪唬葫弧蝴话华化花划画滑哗桦猾怀坏徊淮槐欢换还环缓患幻唤宦焕痪涣黄皇荒晃慌煌惶恍谎簧凰幌蝗会回汇挥辉灰惠毁悔恢慧绘徽讳贿徊晦秽诲卉婚混魂昏浑荤和或活火获货伙祸惑霍豁",
  j: "几给己机记及计即基济辑级极寄际技集纪击奇急激继既积籍鸡吉挤迹季寂绩疾饥祭缉忌剂圾肌嫉讥藉叽脊冀稽妓棘畸唧鲫箕家加价假架甲佳驾夹嫁嘉贾稼茄挟颊侥钾见间件建简坚监减渐检健兼剑艰肩键荐尖鉴剪践奸捡箭舰拣贱溅煎俭槛碱歼茧柬涧将讲强江奖降蒋疆酱姜浆僵匠缰桨教交觉校叫较角脚焦骄郊轿搅嚼胶缴绞饺椒矫娇狡浇跤窖剿侥蕉酵礁界解接结节街姐阶介借戒杰届皆捷截洁揭劫竭藉睫诫秸芥进今金近尽仅紧禁劲津斤谨锦筋晋巾浸襟经京精境警竟静惊景敬睛镜竞净井径晶荆兢颈靖鲸茎窘就九究酒久旧救纠揪疚舅韭灸臼玖局据居句举具剧巨聚拒俱距惧菊拘矩桔驹鞠沮锯炬橘捐卷倦眷娟绢鹃觉绝决脚嚼掘诀崛爵倔军均君俊峻钧菌骏竣",
  k: "卡咖开慨凯揩楷看刊堪砍坎槛勘抗康慷扛炕亢糠考靠铐烤拷可克科客刻课颗渴呵棵咳苛磕壳坷蝌肯恳啃垦坑吭空恐控孔口扣抠寇叩苦哭库裤酷枯窟夸跨垮挎会快块筷款宽况狂矿框旷眶筐亏愧溃窥魁馈盔葵困昆捆坤括阔扩廓",
  l: "拉啦辣腊喇垃蜡来赖莱睐兰蓝栏烂懒览滥拦篮揽澜榄婪缆浪狼朗郎廊琅榔老劳牢捞姥唠烙酪涝了乐勒肋类泪累雷蕾垒磊擂肋冷愣棱里理力利立李历离例礼丽励黎厉璃莉哩粒俐漓栗狸梨隶吏沥篱厘犁雳鲤痢荔砾俩联连脸练恋怜莲廉炼帘链敛镰两量良亮辆梁俩凉粮谅粱晾了料聊疗辽僚寥撩缭嘹列烈裂劣猎咧林临邻琳淋凛吝鳞磷躏赁领令另灵零龄凌玲铃陵岭拎伶聆棱菱羚六留流陆刘溜柳碌瘤榴浏硫琉馏龙隆笼胧拢咙聋垄窿楼陋漏搂篓娄路陆录卢露鲁炉鹿碌庐芦颅禄卤虏赂律旅绿率虑履屡侣缕驴吕滤铝氯乱卵峦略掠论轮伦沦仑抡落罗络洛逻裸骆萝螺锣箩烙骡",
  m: "马吗妈码麻骂嘛抹玛蚂蟆买卖麦埋迈脉满慢漫曼蛮馒瞒蔓忙茫盲芒氓莽毛冒猫贸矛帽貌茅茂卯锚么没美每妹眉梅媒枚魅煤昧霉玫媚们门闷梦蒙猛盟朦孟萌檬锰密米秘迷弥谜觅眯蜜靡咪泌面免棉眠缅绵勉妙描秒庙苗渺瞄藐灭蔑民敏悯闽皿名明命鸣铭冥谬默莫模末磨摸摩寞漠墨抹魔陌嘿沫膜蘑茉馍摹某谋目母木幕姆慕牧墓募暮亩穆睦拇沐牡",
  n: "那拿呢哪纳娜呐捺钠乃奶奈耐难南男囊脑闹恼挠瑙呢内馁嫩能你呢尼泥逆匿拟腻妮溺年念粘碾捻撵娘酿鸟尿捏聂孽您宁凝拧泞狞柠牛纽扭钮拗农弄浓脓怒努奴女暖虐疟诺挪懦糯",
  o: "哦欧偶殴呕鸥藕",
  p: "怕爬帕扒趴啪耙派排牌拍徘湃判盘盼叛畔潘攀旁庞胖乓膀磅螃跑炮抛泡袍刨配陪培佩赔沛胚盆喷朋鹏碰彭捧棚蓬膨烹篷砰澎批否皮屁披疲辟啤脾匹僻劈譬坯霹便片篇偏骗翩扁票漂飘瓢撇品贫拼频聘平评瓶凭萍乒屏苹坪破迫颇婆坡泊泼魄剖普铺扑朴谱浦葡蒲仆脯瀑菩圃",
  q: "起其期气七奇妻企器汽棋齐旗弃启骑欺歧岂戚凄泣契乞祈漆迄脐栖崎砌鳍柒恰洽掐前钱千签欠牵浅潜迁谦遣歉纤嵌乾谴铅钳黔枪墙抢腔呛桥悄乔巧侨瞧敲翘俏窍峭锹撬跷憔切且窃怯茄砌亲钦琴侵秦勤芹擒寝沁禽情请青清轻晴庆倾卿擎顷氢蜻穷琼求球秋囚丘蚯去取区曲趣屈趋驱渠躯娶岖戌全权圈劝泉券拳犬痊却确缺雀瘸鹊群裙强",
  r: "然染燃冉让嚷壤瓤扰绕饶热惹人任认忍仁韧刃纫壬仍扔日容荣融蓉溶绒熔榕戎茸冗肉柔揉蹂如入辱儒乳汝褥蠕软瑞锐蕊润闰若弱",
  s: "洒撒萨赛塞腮三散伞叁丧桑嗓扫骚嫂梢臊搔色塞涩瑟森僧杀沙啥傻厦刹纱煞砂霎鲨晒筛山善闪衫删煽扇陕珊杉擅掺栅赡上商伤尚赏裳晌少绍烧稍勺哨梢捎社设舍涉射摄舌蛇奢赦谁什身深神参甚申审沈伸慎渗绅肾呻婶生声省胜升圣盛剩牲绳甥笙是时十事实使世市识始士师诗式失史视示食室势试石释施适氏驶饰尸拾逝湿誓狮嗜蚀屎侍匙恃柿矢拭手受收首授守售瘦寿兽书数术属输树述熟束署殊舒叔鼠疏淑抒薯梳暑竖蜀恕墅漱枢赎蔬曙庶刷耍率衰摔甩帅蟀涮栓拴双爽霜水谁税睡顺瞬吮说硕烁四死思斯司似私丝寺撕肆嘶伺饲祀巳送松宋诵耸颂讼搜艘嗽苏诉速素俗肃宿塑溯酥粟算酸蒜岁随虽碎遂祟隧髓穗隋孙损笋所索缩锁琐梭嗦唆",
  t: "他她它踏塔塌蹋太台态泰抬胎汰苔谈探弹坦叹坛摊贪滩毯谭潭瘫炭痰碳檀堂唐汤躺糖趟倘烫淌膛塘棠讨套逃涛掏陶桃淘滔萄特腾疼藤誊体提题替踢梯啼涕蹄剔剃惕屉天田填甜添舔恬条调跳挑迢铁贴帖听停庭厅挺亭廷艇蜓同通统痛童彤筒铜桶捅桐瞳头投偷透土突图途徒屠涂吐兔秃凸团推退腿褪颓蜕吞屯褪臀囤豚托脱拖妥拓驼唾椭驮鸵",
  w: "瓦挖袜娃哇凹蛙洼外歪万完晚湾玩碗弯挽顽腕婉惋宛丸豌皖望王往网忘亡汪旺枉妄为位未委维味围卫威微伟谓唯危慰尾违魏蔚伪畏胃喂惟巍纬萎苇尉帷偎薇猬文问闻温稳吻纹蚊紊瘟翁嗡我握窝卧沃涡蜗无五物务武午舞误恶吴屋伍悟吾污乌雾侮捂巫呜诬勿梧戊芜鹉蜈",
  x: "西系息希喜席习细戏吸洗惜稀悉析夕牺袭昔熙溪隙嘻锡晰媳熄膝犀徙蟋下夏吓峡厦侠狭霞瞎暇虾唬辖匣现先显线险限县鲜献闲宪陷贤仙嫌咸羡掀弦纤衔馅腺想相向象香乡像响项享降箱详祥巷厢湘橡翔镶小笑校消效晓销潇肖萧孝宵削嚣啸硝霄淆哮箫些写谢协鞋携斜泄胁歇谐邪械屑卸挟懈泻蟹蝎心新信欣辛薪馨芯衅锌行性形兴星型姓幸刑醒腥杏猩雄兄胸凶熊匈汹修休秀袖宿臭羞绣朽锈嗅许续需须徐序虚绪吁蓄叙畜恤絮墟旭婿戌酗选宣旋悬券喧轩玄炫渲绚癣学血雪削穴靴薛寻询训迅讯巡逊循旬熏勋驯荤殉汛",
  y: "亚压雅牙呀押涯讶鸦哑鸭崖丫芽衙轧眼言严演研烟验延沿掩颜厌炎燕阎宴盐咽岩雁焰艳焉淹衍谚檐蜒唁砚堰样洋阳央杨养扬仰羊痒漾氧鸯秧殃要摇药耀遥邀腰姚咬尧谣窑夭肴妖吆钥侥舀也业夜爷叶野页液咽拽冶椰腋一以意已义议医易衣艺依译移异益亦亿疑遗忆宜椅伊仪谊抑翼矣役艾乙溢毅蛇逸姨夷怡蚁倚疫绎贻屹邑胰壹因音引印银隐饮阴姻瘾吟寅殷淫茵荫蚓应英影营迎硬映赢盈颖鹰婴蝇樱莹荧萤莺鹦哟用永拥勇涌踊泳庸佣咏有又由友游右油优邮幽尤忧犹悠幼诱佑酉于与语育余遇狱雨欲预予鱼玉愈域誉吁宇寓豫愚舆粥郁喻羽娱裕愉禹浴御逾渔渝隅迂榆屿淤芋员元原院远愿园源圆怨缘援冤袁渊苑猿鸳月乐越约阅跃曰悦岳粤钥运云允韵晕孕匀蕴酝耘陨",
  z: "杂扎砸咋在再载灾仔宰哉栽咱赞暂藏脏葬赃早造遭糟澡灶躁噪凿枣皂燥蚤藻则责泽择咋贼怎增赠憎炸扎咋诈乍眨渣栅轧闸榨喳摘债宅窄斋寨战展站占沾斩辗粘盏崭瞻绽毡栈长张章丈掌涨帐障账胀仗杖彰樟着找照招朝赵召罩兆昭肇沼这着者折哲浙遮辙蔗真阵镇震针珍振诊枕斟贞侦疹政正证整争征挣郑症睁蒸怔筝拯狰之只知至制直治指支志职致值织纸止质执智置址枝秩植旨滞帜稚挚汁掷殖芝吱肢脂侄窒蜘趾中种重众终钟忠衷肿仲周州洲粥舟皱骤轴宙咒昼肘帚主住注助著逐诸朱驻珠祝猪筑竹煮嘱柱烛铸株瞩蛛拄贮蛀抓爪拽传专转赚撰砖装状壮庄撞妆幢桩追坠缀锥赘椎准谆着桌捉卓琢灼酌拙浊茁啄子自字资咨紫滋仔姿吱兹籽姊总宗纵踪综棕走奏揍组足族祖租阻卒赚钻最罪嘴醉尊遵作做坐座左昨琢佐凿撮",
};

// Local Variables:
// coding: utf-8
// tab-width: 2
// js-indent-level: 2
// End:
// vim: set fs=javascript fenc=utf-8 et ts=2 sts=2 sw=2
