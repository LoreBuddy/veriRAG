interface ModeCardProps {
    icon: string;
    title: string;
    subtitle: string;
    active?: boolean;
    /** Pass for toggle-style cards so assistive tech announces the pressed state. */
    pressed?: boolean;
    disabled?: boolean;
    tooltip?: string;
    onClick?: () => void;
}

export default function ModeCard({
    icon,
    title,
    subtitle,
    active,
    pressed,
    disabled,
    tooltip,
    onClick,
}: ModeCardProps) {
    return (
        <button
            type="button"
            className={active ? 'active' : ''}
            aria-pressed={pressed}
            disabled={disabled}
            title={tooltip}
            onClick={onClick}
        >
            <span>
                <i className={icon} />
            </span>
            <strong>{title}</strong>
            <small>{subtitle}</small>
        </button>
    );
}
