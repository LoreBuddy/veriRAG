interface ModeBannerProps {
    icon: string;
    text: string;
    actionLabel: string;
    actionAriaLabel: string;
    actionDisabled?: boolean;
    onAction: () => void;
}

export default function ModeBanner({
    icon,
    text,
    actionLabel,
    actionAriaLabel,
    actionDisabled,
    onAction,
}: ModeBannerProps) {
    return (
        <div className="selected-mode-banner">
            <i className={icon} aria-hidden="true" />
            <span>{text}</span>
            <button type="button" disabled={actionDisabled} onClick={onAction} aria-label={actionAriaLabel}>
                {actionLabel}
            </button>
        </div>
    );
}
