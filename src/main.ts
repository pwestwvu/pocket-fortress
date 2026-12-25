import './ui/styles.css';
import { AppShell } from './ui/AppShell';

const root = document.getElementById('app');
if (root) {
  const shell = new AppShell(root);
  void shell.mount();
}
