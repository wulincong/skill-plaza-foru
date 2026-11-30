/* 沙箱内的人才统计原生工具。工具定义、调用拦截与本轮预算沿用广场的 talent-data-query/scripts/pi-tools.mjs，
   只把执行换成经任务网关的受管查询（talent-demand.mjs）：resolve 与 query 由宿主上的共享查询技能执行，
   inspect 与 capabilities 直接用安装的真实实现。沙箱里没有连接配置，也拿不到密码。 */

import registerTalentQuery from '../.agents/skills/talent-data-query/scripts/pi-tools.mjs'
import { gatewayDemand } from './talent-demand.mjs'

export default function registerSandboxTalentTools(pi) {
  return registerTalentQuery(pi, { queryImpl: gatewayDemand })
}
