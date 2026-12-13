## MODIFIED Requirements
### Requirement: 视频清单
集 MAY 带媒体版本号 `rev`：有版本号时，这一集的视频、字幕、封面地址末尾 SHALL 加 `?v=<rev>`；同名覆盖重新上传后 MUST 更新版本号，避免浏览器继续使用旧缓存。（其余内容见 specs/venue-cinema/spec.md 当前版本）

#### Scenario: 重新上传后换版本号
- **WHEN** 《下课以后》第 2 集换新画面后同名覆盖上传，清单里的 `rev` 改为新日期
- **THEN** 节目单封面地址随之变化，浏览器重新下载新封面，不再显示旧图；没有版本号的集地址不带参数
