// Font Awesome icon of a notice by severity (toasts: CustomToastMessage.vue; timeline bar: TimelineNoticeMessage.vue)
export const NOTICE_ICONS = {
    info: 'fa-solid fa-circle-info',
    success: 'fa-solid fa-circle-check',
    warn: 'fa-solid fa-triangle-exclamation',
    error: 'fa-solid fa-circle-xmark'
}

export const noticeIcon = (severity) => NOTICE_ICONS[severity] || NOTICE_ICONS.info
