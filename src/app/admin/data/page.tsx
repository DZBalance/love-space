import { Download, FolderArchive } from "lucide-react";
import { PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";

export default async function Data() {
  await requireAdmin();
  return <><PageIntro label="KEEP A COPY" title="数据备份" description="导出网站记录，或在可信设备上创建包含媒体文件的完整备份。" />
    <div className="two-columns"><article className="panel form"><h2>导出记录</h2><p>导出 JSON 包含回忆、设置和审核记录。存储文件需要通过完整备份一起导出。</p>
      <a href="/api/admin/export" className="button primary" download><Download size={16} /> 下载 JSON</a></article>
      <article className="panel form"><h2><FolderArchive size={19} /> 完整备份</h2><p>按项目 README 的备份说明运行命令。完整备份包含数据库记录、媒体原件与预览。将情书密钥单独保管，恢复时需要使用同一把密钥。</p></article>
    </div></>;
}
