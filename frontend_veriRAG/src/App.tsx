import { useState } from 'react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { useCapabilities } from '@/hooks/useCapabilities';
import { useChat } from '@/hooks/useChat';
import type { AdminNav, Nav } from '@/types/app';
import Sidebar from '@/components/Layout/Sidebar';
import AdminWorkspace from '@/components/Layout/AdminWorkspace';
import HistoryDrawer from '@/components/Chat/HistoryDrawer';
import ChatPage from '@/components/Chat/ChatPage';
import AuthPage from '@/components/Auth/AuthPage';
import AuthRestoring from '@/components/Auth/AuthRestoring';

export default function App() {
    const { theme, toggleTheme } = useTheme();
    const auth = useAuth();
    const caps = useCapabilities(auth.session);
    const [nav, setNav] = useState<Nav>('chat');
    const [historyOpen, setHistoryOpen] = useState(false);

    const chat = useChat({
        session: auth.session,
        selectedMode: caps.selectedMode,
        setSelectedMode: caps.setSelectedMode,
        webResearchSkill: caps.webResearchSkill,
        knowledgeBaseSkill: caps.knowledgeBaseSkill,
        onThreadOpened: () => {
            setHistoryOpen(false);
            setNav('chat');
        },
    });

    const logout = async () => {
        chat.reset();
        await auth.signOut();
    };

    const openThread = (threadId: string) => void chat.openThread(threadId);

    const renderMain = () => {
        if (!auth.authResolved) return <AuthRestoring />;
        if (!auth.session) return <AuthPage auth={auth} />;
        if (nav === 'chat' || nav === 'history') {
            return <ChatPage chat={chat} caps={caps} onOpenHistory={() => setHistoryOpen(true)} />;
        }
        return (
            <AdminWorkspace
                nav={nav as AdminNav}
                username={auth.session.username}
                onWebResearchUpdated={caps.refreshWebResearchCapability}
            />
        );
    };

    return (
        <div className="app-page">
            <div className="aurora-orb aurora-orb-one" aria-hidden="true" />
            <div className="aurora-orb aurora-orb-two" aria-hidden="true" />
            <div className="app-wrapper">
                <Sidebar
                    session={auth.session}
                    threads={chat.threads}
                    threadId={chat.threadId}
                    nav={nav}
                    historyOpen={historyOpen}
                    theme={theme}
                    onNavigate={setNav}
                    onOpenHistory={() => setHistoryOpen(true)}
                    onOpenThread={openThread}
                    onToggleTheme={toggleTheme}
                    onLogout={() => void logout()}
                />
                <main className="main-content">
                    <HistoryDrawer
                        open={historyOpen}
                        threads={chat.threads}
                        threadId={chat.threadId}
                        onClose={() => setHistoryOpen(false)}
                        onRefresh={() => void chat.refreshThreads()}
                        onOpenThread={openThread}
                    />
                    {renderMain()}
                </main>
            </div>
        </div>
    );
}
