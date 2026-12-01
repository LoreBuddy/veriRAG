interface NavButtonProps {
    icon: string;
    label: string;
    active?: boolean;
    count?: number;
    ariaLabel?: string;
    onClick: () => void;
}

export default function NavButton({ icon, label, active, count, ariaLabel, onClick }: NavButtonProps) {
    return (
        <button
            type="button"
            className={`nav-btn ${active ? 'active' : ''}`}
            aria-label={ariaLabel}
            onClick={onClick}
        >
            <i className={icon} />
            <span>{label}</span>
            {count ? <small className="nav-count">{count}</small> : null}
        </button>
    );
}
